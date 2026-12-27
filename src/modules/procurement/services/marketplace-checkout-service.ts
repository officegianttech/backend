import { randomBytes } from "node:crypto";
import type { Request } from "express";
import mongoose, { Types, type ClientSession, type HydratedDocument } from "mongoose";
import { z } from "zod";
import { env } from "../../../shared/config/env.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { ProductModel } from "../../catalog/models/product.js";
import { getCategorySummaries } from "../../catalog/services/category-service.js";
import { EMAIL_UNVERIFIED_CODE } from "../../identity/lib/email-verify-token.js";
import { requireUser } from "../../identity/lib/require-user.js";
import { UserModel } from "../../identity/models/user.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import {
  fromPaystackAmountKobo,
  initializePaystackTransaction,
  paystackChannel,
  toPaystackAmountKobo,
  verifyPaystackTransaction,
} from "../../payments/lib/paystack.js";
import { marketplaceOrderMoney } from "../lib/marketplace-money.js";
import { sendMarketplaceOrderPlacedEmail } from "./marketplace-order-mail.js";
import {
  classifyStockFailure,
  computeLinesMoney,
  createDeliveryCode,
  createOrderNumber,
  formatStockIssuesMessage,
  groupLinesByVendor,
  OG_SUPPLY_SOURCE_KEY,
  supplySourceKey,
  type RequisitionLineLike,
  type StockIssue,
} from "../lib/order-from-requisition.js";
import { FulfillmentModel, type Fulfillment } from "../models/fulfillment.js";
import {
  MARKETPLACE_CHECKOUT_HOLD_MS,
  MarketplaceCheckoutModel,
  type MarketplaceCheckout,
} from "../models/marketplace-checkout.js";
import { OrderModel, type Order } from "../models/order.js";
import { PaymentModel, type Payment } from "../models/payment.js";

type CheckoutDoc = HydratedDocument<MarketplaceCheckout>;
type PaymentDoc = HydratedDocument<Payment>;
type OrderDoc = HydratedDocument<Order>;
type FulfillmentDoc = HydratedDocument<Fulfillment>;

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), "Invalid product");

const checkoutInputSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: objectIdSchema,
        quantity: z.coerce.number().int().min(1).max(99),
      }),
    )
    .min(1, "Add items to your cart")
    .max(50),
  firstName: z.string().trim().min(1, "Enter a first name"),
  lastName: z.string().trim().min(1, "Enter a last name"),
  email: z.email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .refine((value) => value.replace(/\D/g, "").length >= 10, "Enter a phone number"),
  company: z.string().trim().optional().default(""),
  notes: z.string().trim().optional().default(""),
  address: z.object({
    label: z.string().trim().min(1, "Enter a delivery address"),
    line1: z.string().trim().min(1, "Enter a delivery address"),
    line2: z.string().trim().optional().default(""),
    city: z.string().trim().optional().default(""),
    state: z.string().trim().optional().default(""),
    lat: z.number().finite(),
    lng: z.number().finite(),
  }),
});

function isDuplicateKey(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: number }).code === 11000,
  );
}

function paymentSource(
  payment: Pick<Payment, "source" | "checkoutId" | "invoiceId">,
) {
  if (payment.source === "marketplace_checkout") return "marketplace_checkout";
  if (payment.checkoutId && !payment.invoiceId) return "marketplace_checkout";
  return "invoice";
}

function createMarketplacePaymentReference(checkoutId: string) {
  return `ogm_${checkoutId}_${randomBytes(8).toString("hex")}`;
}

async function failPayment(
  payment: PaymentDoc,
  input: {
    providerReference?: string;
    verifiedAmount?: number;
    verifiedCurrency?: string;
    channel?: string;
    failureReason: string;
  },
) {
  if (payment.status === "succeeded") return payment;
  const failed = await PaymentModel.findOneAndUpdate(
    {
      _id: payment._id,
      status: { $in: ["pending", "processing", "failed"] },
    },
    {
      $set: {
        status: "failed",
        providerReference: input.providerReference || payment.providerReference,
        verifiedAmount: input.verifiedAmount ?? payment.verifiedAmount,
        verifiedCurrency: input.verifiedCurrency ?? payment.verifiedCurrency,
        ...(input.channel !== undefined ? { channel: input.channel } : {}),
        overpaymentAmount: 0,
        failureReason: input.failureReason,
      },
    },
    { new: true },
  );
  return failed ?? payment;
}

async function releaseHolds(
  checkout: CheckoutDoc,
  session?: ClientSession,
) {
  if (!checkout.stockHeld) return;
  for (const hold of checkout.holds) {
    await ProductModel.updateOne(
      { _id: hold.productId },
      { $inc: { stock: hold.quantity } },
      session ? { session } : {},
    );
  }
  checkout.stockHeld = false;
  await checkout.save(session ? { session } : {});
}

async function expireOpenCheckouts(userId: Types.ObjectId) {
  const open = await MarketplaceCheckoutModel.find({
    userId,
    status: "pending",
    expiresAt: { $lte: new Date() },
  });

  for (const checkout of open) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const locked = await MarketplaceCheckoutModel.findOne({
        _id: checkout._id,
        status: "pending",
      }).session(session);
      if (!locked) {
        await session.commitTransaction();
        continue;
      }
      await releaseHolds(locked, session);
      locked.status = "expired";
      locked.failureReason = "Checkout expired before payment";
      await locked.save({ session });
      if (locked.paymentId) {
        await PaymentModel.updateOne(
          {
            _id: locked.paymentId,
            status: { $in: ["pending", "processing"] },
          },
          {
            $set: {
              status: "cancelled",
              failureReason: "Checkout expired before payment",
            },
          },
          { session },
        );
      }
      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
  }
}

async function cancelOpenCheckoutsForUser(userId: Types.ObjectId) {
  await expireOpenCheckouts(userId);
  const open = await MarketplaceCheckoutModel.find({
    userId,
    status: { $in: ["pending", "processing"] },
  });

  for (const checkout of open) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const locked = await MarketplaceCheckoutModel.findOne({
        _id: checkout._id,
        status: { $in: ["pending", "processing"] },
      }).session(session);
      if (!locked) {
        await session.commitTransaction();
        continue;
      }
      await releaseHolds(locked, session);
      locked.status = "cancelled";
      locked.failureReason = "Replaced by a new checkout";
      await locked.save({ session });
      if (locked.paymentId) {
        await PaymentModel.updateOne(
          {
            _id: locked.paymentId,
            status: { $in: ["pending", "processing"] },
          },
          {
            $set: {
              status: "cancelled",
              failureReason: "Replaced by a new checkout",
            },
          },
          { session },
        );
      }
      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
  }
}

export type PublicMarketplaceOrderLine = {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  imageUrl: string;
  unitLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type PublicMarketplaceOrder = {
  id: string;
  orderNumber: string;
  status: string;
  placedAt: string;
  buyer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    company: string;
  };
  deliveryAddress: {
    label: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    phone: string;
  };
  notes: string;
  lines: PublicMarketplaceOrderLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  currency: string;
};

function toPublicMarketplaceOrder(
  order: OrderDoc,
  fulfillments: FulfillmentDoc[],
): PublicMarketplaceOrder {
  const lines = fulfillments.flatMap((fulfillment) =>
    fulfillment.lines.map((line) => ({
      productId: String(line.productId),
      name: line.name,
      sku: line.sku ?? "",
      categoryName: line.categoryName ?? "",
      imageUrl: line.imageUrl ?? "",
      unitLabel: line.unitLabel,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
  );

  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status,
    placedAt: new Date(order.placedAt).toISOString(),
    buyer: {
      firstName: order.buyer?.firstName?.trim() || "",
      lastName: order.buyer?.lastName?.trim() || "",
      email: order.buyer?.email?.trim() || "",
      phone: order.buyer?.phone?.trim() || "",
      company: order.buyer?.company?.trim() || "",
    },
    deliveryAddress: {
      label: order.deliveryAddress.label,
      line1: order.deliveryAddress.line1,
      line2: order.deliveryAddress.line2 ?? "",
      city: order.deliveryAddress.city ?? "",
      state: order.deliveryAddress.state ?? "",
      phone: order.deliveryAddress.phone ?? "",
    },
    notes: order.notes?.trim() || "",
    lines,
    itemCount: order.itemCount,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    vat: order.vat,
    total: order.total,
    currency: "NGN",
  };
}

export type MarketplaceCheckoutStartResult = {
  checkoutId: string;
  reference: string;
  authorizationUrl: string;
  accessCode: string;
  publicKey: string;
  amount: number;
  amountKobo: number;
  currency: string;
  customerEmail: string;
};

export type MarketplaceCheckoutStatusResult = {
  status: "processing" | "paid" | "failed" | "expired";
  reference: string;
  amount: number;
  currency: string;
  failureReason: string | null;
  order: PublicMarketplaceOrder | null;
};

async function loadOrderForCheckout(checkout: CheckoutDoc) {
  if (!checkout.orderId) return null;
  const order = await OrderModel.findById(checkout.orderId);
  if (!order) return null;
  const fulfillments = await FulfillmentModel.find({
    orderId: order._id,
  }).sort({ createdAt: 1 });
  return toPublicMarketplaceOrder(order, fulfillments);
}

export async function createMarketplaceCheckout(
  req: Request,
): Promise<MarketplaceCheckoutStartResult> {
  const { user } = await requireUser(req);
  if (!user.emailVerifiedAt && user.emailVerifySentAt) {
    throw new AppError("Confirm your email to check out", 403, {
      code: EMAIL_UNVERIFIED_CODE,
    });
  }
  const data = checkoutInputSchema.parse(req.body);

  const mergedQty = new Map<string, number>();
  for (const line of data.lines) {
    mergedQty.set(
      line.productId,
      (mergedQty.get(line.productId) ?? 0) + line.quantity,
    );
  }
  const productIds = [...mergedQty.keys()];
  const products = await ProductModel.find({
    _id: { $in: productIds },
  }).select(
    "name sku unit unitLabel unitPrice stock status vendorId minOrderQty images categoryId",
  );
  const productsById = new Map(
    products.map((product) => [String(product._id), product]),
  );

  const partnerIds = [
    ...new Set(
      products
        .map((product) => supplySourceKey(product.vendorId))
        .filter((id) => id !== OG_SUPPLY_SOURCE_KEY),
    ),
  ];
  const vendors = await VendorModel.find({
    _id: { $in: partnerIds },
    status: "approved",
  }).select("tradingName");
  const approvedVendorsById = new Map(
    vendors.map((vendor) => [String(vendor._id), vendor]),
  );

  const categoryMap = await getCategorySummaries(
    products.map((product) => product.categoryId as Types.ObjectId),
  );

  const lineIssues: StockIssue[] = [];
  const snapshotLines: RequisitionLineLike[] = [];

  for (const [productId, quantity] of mergedQty) {
    const product = productsById.get(productId);
    if (!product || product.status !== "active") {
      lineIssues.push({
        productId,
        name: product?.name || "Item",
        code: "unavailable",
        need: quantity,
        have: 0,
      });
      continue;
    }

    const sourceKey = supplySourceKey(product.vendorId);
    if (
      sourceKey !== OG_SUPPLY_SOURCE_KEY &&
      !approvedVendorsById.has(sourceKey)
    ) {
      lineIssues.push({
        productId,
        name: product.name,
        code: "unavailable",
        need: quantity,
        have: 0,
      });
      continue;
    }

    const minOrderQty = Math.max(1, Math.floor(product.minOrderQty ?? 1));
    if (quantity < minOrderQty) {
      lineIssues.push({
        productId,
        name: product.name,
        code: "min_order_qty",
        need: quantity,
        have: Math.max(0, Math.floor(product.stock ?? 0)),
        minOrderQty,
      });
      continue;
    }

    const categoryInfo = categoryMap.get(String(product.categoryId));
    snapshotLines.push({
      productId: product._id,
      vendorId: product.vendorId ?? null,
      name: product.name,
      sku: product.sku,
      categoryName: categoryInfo?.category.name ?? "",
      vendorName: approvedVendorsById.get(sourceKey)?.tradingName ?? "",
      imageUrl: product.images?.[0] ?? "",
      unit: product.unit,
      unitLabel: product.unitLabel?.trim() || product.unit,
      unitPrice: Math.max(0, Math.round(product.unitPrice)),
      quantity,
    });
  }

  if (lineIssues.length > 0) {
    throw new AppError(formatStockIssuesMessage(lineIssues), 400, {
      issues: lineIssues,
    });
  }

  const lineMoney = computeLinesMoney(snapshotLines);
  const orderMoney = marketplaceOrderMoney({
    subtotal: lineMoney.subtotal,
    discount: 0,
    itemCount: lineMoney.itemCount,
  });

  const buyer = {
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email.trim().toLowerCase(),
    phone: data.phone,
    company: data.company ?? "",
  };
  const deliveryAddress = {
    label: data.address.label,
    line1: data.address.line1,
    line2: data.address.line2 ?? "",
    city: data.address.city ?? "",
    state: data.address.state ?? "",
    phone: data.phone,
    lat: data.address.lat,
    lng: data.address.lng,
  };

  await cancelOpenCheckoutsForUser(user._id);

  const session = await mongoose.startSession();
  let checkout: CheckoutDoc | null = null;
  try {
    session.startTransaction();
    const created = await MarketplaceCheckoutModel.create(
      [
        {
          userId: user._id,
          status: "pending",
          buyer,
          deliveryAddress,
          notes: data.notes ?? "",
          lines: lineMoney.lines.map((line) => ({
            productId: line.productId,
            name: line.name,
            sku: line.sku,
            categoryName: line.categoryName,
            imageUrl: line.imageUrl,
            unit: line.unit,
            unitLabel: line.unitLabel,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            lineTotal: line.lineTotal,
            vendorId: line.vendorId ?? null,
            vendorName: line.vendorName ?? "",
          })),
          holds: [...mergedQty.entries()].map(([productId, quantity]) => ({
            productId,
            quantity,
          })),
          stockHeld: false,
          itemCount: lineMoney.itemCount,
          subtotal: orderMoney.subtotal,
          discount: orderMoney.discount,
          shipping: orderMoney.shipping,
          vat: orderMoney.vat,
          total: orderMoney.total,
          currency: "NGN",
          expiresAt: new Date(Date.now() + MARKETPLACE_CHECKOUT_HOLD_MS),
        },
      ],
      { session },
    );
    checkout = created[0] ?? null;
    if (!checkout) throw new AppError("Could not start checkout", 500);

    const stockIssues: StockIssue[] = [];
    for (const [productId, quantity] of mergedQty) {
      const product = productsById.get(productId);
      const result = await ProductModel.updateOne(
        {
          _id: productId,
          status: "active",
          stock: { $gte: quantity },
        },
        { $inc: { stock: -quantity } },
        { session },
      );
      if (result.matchedCount === 0) {
        const live = await ProductModel.findById(productId)
          .session(session)
          .select("stock name status");
        stockIssues.push(
          classifyStockFailure({
            productId,
            name: live?.name || product?.name || "Item",
            need: quantity,
            product: live,
          }),
        );
      }
    }

    if (stockIssues.length > 0) {
      throw new AppError(formatStockIssuesMessage(stockIssues), 400, {
        issues: stockIssues,
      });
    }

    checkout.stockHeld = true;
    await checkout.save({ session });
    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }

  if (!checkout) throw new AppError("Could not start checkout", 500);

  const reference = createMarketplacePaymentReference(String(checkout._id));
  const amountKobo = toPaystackAmountKobo(checkout.total);
  const initiatedAt = new Date();

  const paymentCreated = await PaymentModel.create([
    {
      source: "marketplace_checkout",
      userId: user._id,
      corporateId: null,
      invoiceId: null,
      checkoutId: checkout._id,
      orderId: null,
      amount: checkout.total,
      verifiedAmount: 0,
      verifiedCurrency: "",
      overpaymentAmount: 0,
      currency: "NGN",
      method: "paystack",
      channel: "",
      status: "pending",
      reference,
      providerReference: "",
      customerEmail: buyer.email,
      initiatedByUserId: user._id,
      initiatedAt,
      settledAt: null,
      failureReason: "",
    },
  ]);
  const payment = paymentCreated[0];
  if (!payment) {
    await compensateFailedInit(checkout, "Could not create payment");
    throw new AppError("Could not create payment", 500);
  }

  checkout.paymentId = payment._id;
  checkout.paymentReference = reference;
  checkout.status = "processing";
  await checkout.save();

  if (!user.phone?.trim()) {
    await UserModel.updateOne(
      { _id: user._id, $or: [{ phone: { $exists: false } }, { phone: "" }] },
      { $set: { phone: buyer.phone } },
    );
  }

  try {
    await PaymentModel.findByIdAndUpdate(payment._id, {
      $set: { status: "processing" },
    });

    const initialized = await initializePaystackTransaction({
      email: buyer.email,
      amountKobo,
      reference,
      currency: "NGN",
      metadata: {
        source: "marketplace_checkout",
        checkoutId: String(checkout._id),
        paymentId: String(payment._id),
        userId: String(user._id),
      },
      callbackUrl: `${env.MARKETPLACE_APP_URL}/checkout/success`,
    });

    return {
      checkoutId: String(checkout._id),
      reference: initialized.reference,
      authorizationUrl: initialized.authorization_url,
      accessCode: initialized.access_code,
      publicKey: env.PAYSTACK_PUBLIC_KEY,
      amount: checkout.total,
      amountKobo,
      currency: "NGN",
      customerEmail: buyer.email,
    };
  } catch (error) {
    await compensateFailedInit(
      checkout,
      error instanceof Error ? error.message : "Could not start payment",
      payment,
    );
    throw error;
  }
}

async function compensateFailedInit(
  checkout: CheckoutDoc,
  reason: string,
  payment?: PaymentDoc,
) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const locked = await MarketplaceCheckoutModel.findById(checkout._id).session(
      session,
    );
    if (locked && locked.status !== "paid") {
      await releaseHolds(locked, session);
      locked.status = "failed";
      locked.failureReason = reason;
      await locked.save({ session });
    }
    if (payment) {
      await failPayment(payment, { failureReason: reason });
    }
    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

async function createOrderFromPaidCheckout(
  checkout: CheckoutDoc,
  payment: PaymentDoc,
): Promise<{ order: OrderDoc; fulfillments: FulfillmentDoc[]; created: boolean }> {
  if (checkout.orderId) {
    const existing = await OrderModel.findById(checkout.orderId);
    if (existing) {
      const fulfillments = await FulfillmentModel.find({
        orderId: existing._id,
      }).sort({ createdAt: 1 });
      return { order: existing, fulfillments, created: false };
    }
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const locked = await MarketplaceCheckoutModel.findById(checkout._id).session(
      session,
    );
    if (!locked) throw new AppError("Checkout not found", 404);
    if (locked.orderId) {
      const existing = await OrderModel.findById(locked.orderId).session(session);
      if (existing) {
        const fulfillments = await FulfillmentModel.find({
          orderId: existing._id,
        })
          .session(session)
          .sort({ createdAt: 1 });
        await session.commitTransaction();
        return { order: existing, fulfillments, created: false };
      }
    }

    const snapshotLines: RequisitionLineLike[] = locked.lines.map((line) => ({
      productId: line.productId,
      vendorId: line.vendorId ?? null,
      name: line.name,
      sku: line.sku,
      categoryName: line.categoryName,
      vendorName: line.vendorName,
      imageUrl: line.imageUrl,
      unit: line.unit,
      unitLabel: line.unitLabel,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
    }));
    const lineMoney = computeLinesMoney(snapshotLines);
    const linesByVendor = groupLinesByVendor(snapshotLines);
    const placedAt = new Date();

    let order: OrderDoc | null = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await OrderModel.create(
          [
            {
              orderNumber: createOrderNumber(placedAt),
              buyerType: "individual",
              userId: locked.userId,
              corporateId: null,
              checkoutId: locked._id,
              paymentId: payment._id,
              buyer: {
                firstName: locked.buyer.firstName,
                lastName: locked.buyer.lastName,
                email: locked.buyer.email,
                phone: locked.buyer.phone,
                company: locked.buyer.company ?? "",
              },
              notes: locked.notes ?? "",
              status: "processing",
              deliveryAddress: {
                label: locked.deliveryAddress.label,
                line1: locked.deliveryAddress.line1,
                line2: locked.deliveryAddress.line2 ?? "",
                city: locked.deliveryAddress.city ?? "",
                state: locked.deliveryAddress.state ?? "",
                phone: locked.deliveryAddress.phone ?? "",
                lat: locked.deliveryAddress.lat ?? null,
                lng: locked.deliveryAddress.lng ?? null,
              },
              itemCount: locked.itemCount,
              subtotal: locked.subtotal,
              discount: locked.discount,
              shipping: locked.shipping,
              vat: locked.vat,
              total: locked.total,
              placedAt,
            },
          ],
          { session },
        );
        order = created[0] ?? null;
        break;
      } catch (error) {
        lastError = error;
        if (!isDuplicateKey(error)) throw error;
      }
    }

    if (!order) {
      throw lastError instanceof Error
        ? lastError
        : new AppError("Could not create order", 500);
    }

    const fulfillmentDocs: FulfillmentDoc[] = [];
    let fulfillmentSubtotal = 0;
    for (const [sourceKey, lines] of linesByVendor) {
      const money = computeLinesMoney(lines);
      fulfillmentSubtotal += money.subtotal;
      const vendorName =
        sourceKey === OG_SUPPLY_SOURCE_KEY
          ? ""
          : lines[0]?.vendorName?.trim() || "";
      const created = await FulfillmentModel.create(
        [
          {
            orderId: order._id,
            vendorId:
              sourceKey === OG_SUPPLY_SOURCE_KEY ? null : sourceKey,
            vendorName,
            corporateId: null,
            status: "processing",
            lines: money.lines.map((line) => ({
              productId: line.productId,
              name: line.name,
              sku: line.sku,
              categoryName: line.categoryName,
              imageUrl: line.imageUrl,
              unit: line.unit,
              unitLabel: line.unitLabel,
              unitPrice: line.unitPrice,
              quantity: line.quantity,
              lineTotal: line.lineTotal,
            })),
            itemCount: money.itemCount,
            subtotal: money.subtotal,
            discount: 0,
            shipping: 0,
            vat: 0,
            total: money.subtotal,
            deliveryCode: createDeliveryCode(),
            rider: null,
            estimatedDelivery: "3–5 business days",
            receivedAt: null,
          },
        ],
        { session },
      );
      if (created[0]) fulfillmentDocs.push(created[0]);
    }

    if (fulfillmentSubtotal !== lineMoney.subtotal) {
      throw new AppError("Order line totals do not match", 500);
    }

    locked.status = "paid";
    locked.orderId = order._id;
    locked.stockHeld = false;
    locked.failureReason = "";
    await locked.save({ session });

    await PaymentModel.updateOne(
      { _id: payment._id },
      { $set: { orderId: order._id } },
      { session },
    );

    await session.commitTransaction();
    await sendMarketplaceOrderPlacedEmail({
      order,
      fulfillments: fulfillmentDocs,
    });
    return { order, fulfillments: fulfillmentDocs, created: true };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function settleMarketplacePayment(payment: PaymentDoc): Promise<{
  handled: boolean;
  reason: string;
}> {
  if (paymentSource(payment) !== "marketplace_checkout") {
    return { handled: false, reason: "not_marketplace" };
  }

  const checkout = payment.checkoutId
    ? await MarketplaceCheckoutModel.findById(payment.checkoutId)
    : await MarketplaceCheckoutModel.findOne({
        paymentReference: payment.reference,
      });

  if (!checkout) {
    return { handled: false, reason: "unknown_checkout" };
  }

  if (checkout.status === "paid" && checkout.orderId) {
    await createOrderFromPaidCheckout(checkout, payment);
    return { handled: true, reason: "already_settled" };
  }

  const verified = await verifyPaystackTransaction(payment.reference);
  const channel = paystackChannel(verified.channel);
  if (verified.status !== "success") {
    await failPayment(payment, {
      providerReference: String(verified.id ?? ""),
      verifiedAmount: fromPaystackAmountKobo(verified.amount ?? 0),
      verifiedCurrency: (verified.currency || "").toUpperCase(),
      channel,
      failureReason:
        verified.gateway_response || "Payment was not successful",
    });
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const locked = await MarketplaceCheckoutModel.findById(checkout._id).session(
        session,
      );
      if (locked && locked.status !== "paid") {
        await releaseHolds(locked, session);
        locked.status = "failed";
        locked.failureReason =
          verified.gateway_response || "Payment was not successful";
        await locked.save({ session });
      }
      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
    return { handled: true, reason: "not_successful" };
  }

  const verifiedAmount = fromPaystackAmountKobo(verified.amount ?? 0);
  const verifiedCurrency = (verified.currency || "").toUpperCase();
  const expectedKobo = toPaystackAmountKobo(checkout.total);

  if (verifiedCurrency && verifiedCurrency !== "NGN") {
    await failPayment(payment, {
      providerReference: String(verified.id ?? ""),
      verifiedAmount,
      verifiedCurrency,
      channel,
      failureReason: "Paid currency does not match checkout",
    });
    return { handled: true, reason: "currency_mismatch" };
  }

  if ((verified.amount ?? 0) < expectedKobo) {
    await failPayment(payment, {
      providerReference: String(verified.id ?? ""),
      verifiedAmount,
      verifiedCurrency,
      channel,
      failureReason: "Paid amount is below the checkout total",
    });
    return { handled: true, reason: "underpaid" };
  }

  const overpaymentAmount = Math.max(0, verifiedAmount - checkout.total);
  const settledAt = new Date();
  const claimed = await PaymentModel.findOneAndUpdate(
    {
      _id: payment._id,
      status: { $in: ["pending", "processing", "failed"] },
    },
    {
      $set: {
        status: "succeeded",
        providerReference: String(verified.id ?? payment.providerReference),
        verifiedAmount,
        verifiedCurrency,
        channel,
        overpaymentAmount,
        settledAt,
        failureReason: "",
      },
    },
    { new: true },
  );

  const settledPayment =
    claimed ??
    ((await PaymentModel.findById(payment._id)) as PaymentDoc | null);
  if (!settledPayment) throw new AppError("Could not settle payment", 500);

  if (settledPayment.status !== "succeeded") {
    return { handled: true, reason: "not_claimed" };
  }

  const fresh = await MarketplaceCheckoutModel.findById(checkout._id);
  if (!fresh) throw new AppError("Checkout not found", 404);
  if (
    (fresh.status === "cancelled" || fresh.status === "expired") &&
    !fresh.stockHeld
  ) {
    return { handled: true, reason: "checkout_replaced" };
  }
  await createOrderFromPaidCheckout(fresh, settledPayment);
  return { handled: true, reason: "settled" };
}

export async function getMarketplaceCheckoutByReference(
  req: Request,
): Promise<MarketplaceCheckoutStatusResult> {
  const { user } = await requireUser(req);
  const reference =
    typeof req.query.reference === "string" ? req.query.reference.trim() : "";
  if (!reference) {
    throw new AppError("Payment reference is required", 400);
  }

  const payment = await PaymentModel.findOne({ reference });
  if (
    !payment ||
    paymentSource(payment) !== "marketplace_checkout" ||
    String(payment.userId ?? payment.initiatedByUserId) !== String(user._id)
  ) {
    throw new AppError("Payment not found", 404);
  }

  let checkout = payment.checkoutId
    ? await MarketplaceCheckoutModel.findById(payment.checkoutId)
    : await MarketplaceCheckoutModel.findOne({ paymentReference: reference });

  if (!checkout || String(checkout.userId) !== String(user._id)) {
    throw new AppError("Checkout not found", 404);
  }

  await expireOpenCheckouts(user._id);
  checkout = await MarketplaceCheckoutModel.findById(checkout._id);
  if (!checkout) throw new AppError("Checkout not found", 404);

  if (
    checkout.status === "processing" &&
    payment.status !== "succeeded"
  ) {
    await settleMarketplacePayment(payment);
    checkout = await MarketplaceCheckoutModel.findById(checkout._id);
    if (!checkout) throw new AppError("Checkout not found", 404);
  } else if (checkout.status === "paid" && !checkout.orderId) {
    await createOrderFromPaidCheckout(checkout, payment);
    checkout = await MarketplaceCheckoutModel.findById(checkout._id);
    if (!checkout) throw new AppError("Checkout not found", 404);
  }

  const order = await loadOrderForCheckout(checkout);
  const status =
    checkout.status === "paid"
      ? "paid"
      : checkout.status === "expired"
        ? "expired"
        : checkout.status === "failed" || checkout.status === "cancelled"
          ? "failed"
          : "processing";

  return {
    status,
    reference: payment.reference,
    amount: payment.amount,
    currency: payment.currency || "NGN",
    failureReason: checkout.failureReason || payment.failureReason || null,
    order,
  };
}

export function isMarketplacePayment(
  payment: Pick<Payment, "source" | "checkoutId" | "invoiceId">,
) {
  return paymentSource(payment) === "marketplace_checkout";
}
