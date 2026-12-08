import type { Request } from "express";
import mongoose, { Types, type HydratedDocument } from "mongoose";
import { UserModel } from "../../identity/models/user.js";
import { ProductModel } from "../../catalog/models/product.js";
import { BranchModel } from "../../organizations/models/branch.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import { requireCorporatePermission } from "../../organizations/lib/require-corporate-permission.js";
import { hasCorporatePermission } from "../../organizations/lib/corporate-permissions.js";
import {
  paginatedResult,
  parsePagination,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  aggregateQtyByProductId,
  classifyStockFailure,
  computeLinesMoney,
  createDeliveryCode,
  createOrderNumber,
  formatStockIssuesMessage,
  groupLinesByVendor,
  lineId,
  OG_SUPPLY_SOURCE_KEY,
  supplySourceKey,
  type StockIssue,
} from "../lib/order-from-requisition.js";
import {
  FulfillmentModel,
  type Fulfillment,
  type FulfillmentStatus,
} from "../models/fulfillment.js";
import {
  OrderModel,
  type Order,
  type OrderBuyerType,
  type OrderStatus,
} from "../models/order.js";
import { RequisitionModel } from "../models/requisition.js";
import {
  InvoiceModel,
  type Invoice,
} from "../models/invoice.js";
import { recordAuditEvent } from "../../audit/services/audit-service.js";

type OrderDoc = HydratedDocument<Order>;
type FulfillmentDoc = HydratedDocument<Fulfillment>;
type InvoiceDoc = HydratedDocument<Invoice>;

export type PublicOrderPerson = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type PublicOrderDeliveryAddress = {
  label: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  phone: string;
  lat: number | null;
  lng: number | null;
};

export type PublicFulfillmentLine = {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  imageUrl: string;
  unit: string;
  unitLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type PublicFulfillmentRider = {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  status: string;
  eta: string;
} | null;

/** Buyer-facing package/allocation — no supply-partner identity. */
export type PublicFulfillment = {
  id: string;
  orderId: string;
  status: FulfillmentStatus;
  lines: PublicFulfillmentLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  deliveryCode: string;
  rider: PublicFulfillmentRider;
  estimatedDelivery: string;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PublicOrder = {
  id: string;
  orderNumber: string;
  buyerType: OrderBuyerType;
  status: OrderStatus;
  userId: string;
  requestedBy: PublicOrderPerson | null;
  approvedByUserId: string | null;
  approvedBy: PublicOrderPerson | null;
  approvalNote: string;
  corporateId: string | null;
  requisitionId: string | null;
  branchId: string | null;
  deliveryAddress: PublicOrderDeliveryAddress;
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  placedAt: string;
  fulfillments: PublicFulfillment[];
  createdAt: string;
  updatedAt: string;
};

export type PublicOrderSummary = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfillmentCount: number;
  total: number;
  placedAt: string;
};

function isDuplicateKey(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: number }).code === 11000,
  );
}

export async function loadOrderSummariesByIds(
  orderIds: Array<Types.ObjectId | string | null | undefined>,
): Promise<Map<string, PublicOrderSummary>> {
  const uniqueIds = [
    ...new Set(
      orderIds
        .filter((id): id is Types.ObjectId | string => Boolean(id))
        .map((id) => String(id))
        .filter((id) => Types.ObjectId.isValid(id)),
    ),
  ];
  const summaries = new Map<string, PublicOrderSummary>();
  if (uniqueIds.length === 0) return summaries;

  const orders = await OrderModel.find({ _id: { $in: uniqueIds } }).select(
    "orderNumber status total placedAt",
  );
  if (orders.length === 0) return summaries;

  const counts = await FulfillmentModel.aggregate<{
    _id: Types.ObjectId;
    count: number;
  }>([
    { $match: { orderId: { $in: orders.map((order) => order._id) } } },
    { $group: { _id: "$orderId", count: { $sum: 1 } } },
  ]);
  const countByOrderId = new Map(
    counts.map((row) => [String(row._id), row.count]),
  );

  for (const order of orders) {
    summaries.set(
      String(order._id),
      toPublicOrderSummary(order, countByOrderId.get(String(order._id)) ?? 0),
    );
  }

  return summaries;
}

async function loadPeopleByUserId(
  userIds: Array<string | null | undefined>,
): Promise<Map<string, PublicOrderPerson>> {
  const uniqueIds = [
    ...new Set(
      userIds.filter(
        (id): id is string =>
          typeof id === "string" && Types.ObjectId.isValid(id),
      ),
    ),
  ];
  const people = new Map<string, PublicOrderPerson>();
  if (uniqueIds.length === 0) return people;

  const users = await UserModel.find({ _id: { $in: uniqueIds } }).select(
    "firstName lastName email",
  );

  for (const user of users) {
    people.set(String(user._id), {
      id: String(user._id),
      firstName: user.firstName?.trim() || "",
      lastName: user.lastName?.trim() || "",
      email: user.email?.trim() || "",
    });
  }

  return people;
}

function personFromMap(
  userId: string | null,
  peopleByUserId: Map<string, PublicOrderPerson>,
): PublicOrderPerson | null {
  if (!userId) return null;
  return peopleByUserId.get(userId) ?? null;
}

function toPublicFulfillment(doc: FulfillmentDoc | Fulfillment): PublicFulfillment {
  const rider = doc.rider
    ? {
        id: doc.rider.id?.trim() || "",
        name: doc.rider.name?.trim() || "",
        phone: doc.rider.phone?.trim() || "",
        vehicle: doc.rider.vehicle?.trim() || "",
        plate: doc.rider.plate?.trim() || "",
        status: doc.rider.status,
        eta: doc.rider.eta?.trim() || "",
      }
    : null;

  return {
    id: String(doc._id),
    orderId: String(doc.orderId),
    status: doc.status as FulfillmentStatus,
    lines: (doc.lines ?? []).map((line) => ({
      productId: String(line.productId),
      name: line.name,
      sku: line.sku?.trim() || "",
      categoryName: line.categoryName ?? "",
      imageUrl: line.imageUrl ?? "",
      unit: line.unit,
      unitLabel: line.unitLabel,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
    itemCount: doc.itemCount,
    subtotal: doc.subtotal,
    discount: doc.discount,
    shipping: doc.shipping,
    vat: doc.vat,
    total: doc.total,
    deliveryCode: doc.deliveryCode,
    rider,
    estimatedDelivery: doc.estimatedDelivery ?? "",
    receivedAt: doc.receivedAt ? doc.receivedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function toPublicOrder(
  order: OrderDoc | Order,
  fulfillments: Array<FulfillmentDoc | Fulfillment>,
  peopleByUserId?: Map<string, PublicOrderPerson>,
): Promise<PublicOrder> {
  const userId = String(order.userId);
  const approvedByUserId = order.approvedByUserId
    ? String(order.approvedByUserId)
    : null;
  const people =
    peopleByUserId ?? (await loadPeopleByUserId([userId, approvedByUserId]));

  const address = order.deliveryAddress;

  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    buyerType: order.buyerType as OrderBuyerType,
    status: order.status as OrderStatus,
    userId,
    requestedBy: personFromMap(userId, people),
    approvedByUserId,
    approvedBy: personFromMap(approvedByUserId, people),
    approvalNote: order.approvalNote ?? "",
    corporateId: order.corporateId ? String(order.corporateId) : null,
    requisitionId: order.requisitionId ? String(order.requisitionId) : null,
    branchId: order.branchId ? String(order.branchId) : null,
    deliveryAddress: {
      label: address.label,
      line1: address.line1,
      line2: address.line2 ?? "",
      city: address.city ?? "",
      state: address.state ?? "",
      phone: address.phone ?? "",
      lat: typeof address.lat === "number" ? address.lat : null,
      lng: typeof address.lng === "number" ? address.lng : null,
    },
    itemCount: order.itemCount,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    vat: order.vat,
    total: order.total,
    placedAt: order.placedAt.toISOString(),
    fulfillments: fulfillments.map(toPublicFulfillment),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export function toPublicOrderSummary(
  order: OrderDoc | Order,
  fulfillmentCount: number,
): PublicOrderSummary {
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status as OrderStatus,
    fulfillmentCount,
    total: order.total,
    placedAt: order.placedAt.toISOString(),
  };
}

async function loadOrderBundleOrThrow(
  corporateId: Types.ObjectId,
  orderId: string,
) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError("Order not found", 404);
  }

  const order = await OrderModel.findOne({
    _id: orderId,
    corporateId,
    buyerType: "corporate",
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  const fulfillments = await FulfillmentModel.find({ orderId: order._id }).sort({
    createdAt: 1,
  });

  return { order, fulfillments };
}

export async function getPublicOrderById(
  corporateId: Types.ObjectId,
  orderId: string,
): Promise<PublicOrder> {
  const { order, fulfillments } = await loadOrderBundleOrThrow(
    corporateId,
    orderId,
  );
  return toPublicOrder(order, fulfillments);
}

/**
 * Create Order + Fulfillments after an invoice is paid.
 * Stock is reserved here (not on approve).
 */
export async function createCorporateOrderFromPaidInvoice(input: {
  corporateId: Types.ObjectId;
  actorUserId: Types.ObjectId;
  invoice: InvoiceDoc;
}): Promise<{
  order: OrderDoc;
  fulfillments: FulfillmentDoc[];
  created: boolean;
}> {
  const { corporateId, actorUserId, invoice } = input;

  if (invoice.corporateId.toString() !== corporateId.toString()) {
    throw new AppError("Invoice not found", 404);
  }

  if (invoice.status !== "paid" || !invoice.paidAt) {
    throw new AppError("Invoice must be paid before creating an order", 400);
  }

  if (invoice.orderId) {
    const existing = await OrderModel.findById(invoice.orderId);
    if (existing) {
      const fulfillments = await FulfillmentModel.find({
        orderId: existing._id,
      }).sort({ createdAt: 1 });
      return { order: existing, fulfillments, created: false };
    }
  }

  const requisition = await RequisitionModel.findOne({
    _id: invoice.requisitionId,
    corporateId,
  });
  if (!requisition) {
    throw new AppError("Requisition not found", 404);
  }

  if (requisition.status !== "approved") {
    throw new AppError("Requisition must be approved before ordering", 400);
  }

  if (requisition.orderId) {
    const existing = await OrderModel.findById(requisition.orderId);
    if (existing) {
      const fulfillments = await FulfillmentModel.find({
        orderId: existing._id,
      }).sort({ createdAt: 1 });
      return { order: existing, fulfillments, created: false };
    }
  }

  const approvalNote =
    requisition.decisionNote?.trim() || invoice.notes?.trim() || "";

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const locked = await RequisitionModel.findOne({
      _id: requisition._id,
      corporateId,
      status: "approved",
    }).session(session);

    if (!locked) {
      throw new AppError("Requisition not found", 404);
    }

    if (locked.orderId) {
      const existing = await OrderModel.findById(locked.orderId).session(
        session,
      );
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

    if (!locked.lines || locked.lines.length === 0) {
      throw new AppError("Requisition has no line items", 400);
    }

    const branch = await BranchModel.findOne({
      _id: locked.branchId,
      corporateId,
      status: "active",
    }).session(session);
    if (!branch) {
      throw new AppError("Delivery branch is inactive or missing", 400);
    }
    if (!branch.line1?.trim()) {
      throw new AppError("Delivery branch is missing a street address", 400);
    }

    const productIds = [
      ...new Set(locked.lines.map((line) => lineId(line.productId))),
    ];
    const products = await ProductModel.find({ _id: { $in: productIds } })
      .session(session)
      .select("stock status vendorId name minOrderQty");
    const productsById = new Map(
      products.map((product) => [String(product._id), product]),
    );

    const partnerIds = [
      ...new Set(
        locked.lines
          .map((line) => supplySourceKey(line.vendorId))
          .filter((id) => id !== OG_SUPPLY_SOURCE_KEY),
      ),
    ];
    const vendors = await VendorModel.find({
      _id: { $in: partnerIds },
      status: "approved",
    })
      .session(session)
      .select("tradingName");
    const approvedVendorsById = new Map(
      vendors.map((vendor) => [String(vendor._id), vendor]),
    );

    const lineIssues: StockIssue[] = [];
    for (const line of locked.lines) {
      const productId = lineId(line.productId);
      const sourceKey = supplySourceKey(line.vendorId);
      const quantity = Math.max(0, Math.round(line.quantity));

      if (quantity < 1) {
        throw new AppError(`Invalid quantity for ${line.name}`, 400);
      }

      const product = productsById.get(productId);
      if (!product || product.status !== "active") {
        lineIssues.push({
          productId,
          name: line.name,
          code: "unavailable",
          need: quantity,
          have: 0,
        });
        continue;
      }

      const productSource = supplySourceKey(product.vendorId);
      if (productSource !== sourceKey) {
        throw new AppError(
          `${line.name} sourcing changed — update the requisition and resubmit`,
          400,
        );
      }

      // Sourced lines must still map to an approved partner (internal only).
      if (
        sourceKey !== OG_SUPPLY_SOURCE_KEY &&
        !approvedVendorsById.has(sourceKey)
      ) {
        lineIssues.push({
          productId,
          name: line.name,
          code: "unavailable",
          need: quantity,
          have: 0,
        });
      }
    }

    if (lineIssues.length > 0) {
      throw new AppError(
        formatStockIssuesMessage(lineIssues),
        400,
        { issues: lineIssues },
      );
    }

    const qtyByProductId = aggregateQtyByProductId(locked.lines);
    for (const [productId, quantity] of qtyByProductId) {
      const product = productsById.get(productId);
      if (!product) continue;
      const minOrderQty = Math.max(1, Math.floor(product.minOrderQty ?? 1));
      if (quantity < minOrderQty) {
        lineIssues.push({
          productId,
          name: product.name || "Item",
          code: "min_order_qty",
          need: quantity,
          have: Math.max(0, Math.floor(product.stock ?? 0)),
          minOrderQty,
        });
      }
    }
    if (lineIssues.length > 0) {
      throw new AppError(formatStockIssuesMessage(lineIssues), 400, {
        issues: lineIssues,
      });
    }
    const stockIssues: StockIssue[] = [];
    for (const [productId, quantity] of qtyByProductId) {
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

    const linesByVendor = groupLinesByVendor(locked.lines);
    const orderMoney = computeLinesMoney(locked.lines);

    const placedAt = new Date();
    let order: OrderDoc | null = null;
    let lastError: unknown;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await OrderModel.create(
          [
            {
              orderNumber: createOrderNumber(placedAt),
              buyerType: "corporate",
              userId: locked.createdByUserId,
              corporateId,
              requisitionId: locked._id,
              branchId: locked.branchId,
              approvedByUserId: locked.decidedByUserId ?? actorUserId,
              approvalNote: approvalNote.trim(),
              status: "processing",
              deliveryAddress: {
                label: branch.name,
                line1: branch.line1,
                line2: branch.line2 ?? "",
                city: branch.city ?? "",
                state: branch.state ?? "",
                phone: branch.phone ?? "",
                lat: branch.lat ?? null,
                lng: branch.lng ?? null,
              },
              itemCount: orderMoney.itemCount,
              subtotal: orderMoney.subtotal,
              discount: 0,
              shipping: 0,
              vat: 0,
              total: orderMoney.subtotal,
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
        const existing = await OrderModel.findOne({
          requisitionId: locked._id,
        }).session(session);
        if (existing) {
          await session.abortTransaction();
          const fulfillments = await FulfillmentModel.find({
            orderId: existing._id,
          }).sort({ createdAt: 1 });
          return { order: existing, fulfillments, created: false };
        }
      }
    }

    if (!order) {
      throw lastError instanceof Error
        ? lastError
        : new AppError("Could not create order", 500);
    }

    const fulfillmentDocs: FulfillmentDoc[] = [];
    let fulfillmentTotals = 0;
    for (const [sourceKey, lines] of linesByVendor) {
      const vendor =
        sourceKey === OG_SUPPLY_SOURCE_KEY
          ? null
          : approvedVendorsById.get(sourceKey);
      const money = computeLinesMoney(lines);
      fulfillmentTotals += money.subtotal;

      const created = await FulfillmentModel.create(
        [
          {
            orderId: order._id,
            vendorId:
              sourceKey === OG_SUPPLY_SOURCE_KEY
                ? null
                : sourceKey,
            // Internal only — never returned on buyer order DTOs.
            vendorName: vendor?.tradingName?.trim() || "",
            corporateId,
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

    if (fulfillmentTotals !== order.total) {
      throw new AppError(
        "Order total mismatch while creating fulfillments",
        500,
      );
    }

    const updated = await RequisitionModel.findOneAndUpdate(
      {
        _id: locked._id,
        corporateId,
        status: "approved",
        orderId: null,
      },
      {
        $set: {
          orderId: order._id,
          itemCount: orderMoney.itemCount,
          estimatedTotal: orderMoney.subtotal,
        },
      },
      { new: true, session },
    );

    if (!updated) {
      const raced = await OrderModel.findOne({
        requisitionId: locked._id,
        corporateId,
      }).session(session);
      if (raced) {
        await session.abortTransaction();
        const fulfillments = await FulfillmentModel.find({
          orderId: raced._id,
        }).sort({ createdAt: 1 });
        return { order: raced, fulfillments, created: false };
      }
      throw new AppError("Could not link order to requisition", 409);
    }

    await InvoiceModel.findOneAndUpdate(
      {
        _id: invoice._id,
        corporateId,
        orderId: null,
      },
      { $set: { orderId: order._id } },
      { session },
    );

    await session.commitTransaction();
    return { order, fulfillments: fulfillmentDocs, created: true };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function recordOrderCreatedAudit(input: {
  corporateId: Types.ObjectId;
  actorUserId: Types.ObjectId;
  order: OrderDoc | Order;
  fulfillmentCount: number;
  requisitionId: Types.ObjectId | string;
  requisitionName: string;
}) {
  await recordAuditEvent({
    corporateId: input.corporateId,
    module: "procurement",
    action: "order.created",
    actor: { type: "user", id: input.actorUserId },
    resource: {
      type: "order",
      id: input.order._id,
      displayName: input.order.orderNumber,
    },
    metadata: {
      orderNumber: input.order.orderNumber,
      requisitionId: String(input.requisitionId),
      requisitionName: input.requisitionName,
      fulfillmentCount: input.fulfillmentCount,
      total: input.order.total,
    },
  });
}

function canViewAllCorporateOrders(ctx: {
  isOwner: boolean;
  role?: { permissions: readonly string[] } | null;
}) {
  if (ctx.isOwner) return true;
  if (!ctx.role) return false;
  return hasCorporatePermission(ctx.role.permissions, "orders.view_all");
}

function canViewOrderAsApprover(ctx: {
  isOwner: boolean;
  role?: { permissions: readonly string[] } | null;
}) {
  if (ctx.isOwner) return true;
  if (!ctx.role) return false;
  return hasCorporatePermission(ctx.role.permissions, "approvals.approve");
}

export async function listCorporateOrders(req: Request) {
  const ctx = await requireCorporatePermission(req, [
    "orders.view_all",
    "orders.view_own",
  ]);

  const pagination = parsePagination(req.query);
  const statusRaw =
    typeof req.query.status === "string" ? req.query.status : null;
  const status =
    statusRaw &&
    ["processing", "partially_fulfilled", "fulfilled", "cancelled"].includes(
      statusRaw,
    )
      ? (statusRaw as OrderStatus)
      : null;

  const filter: Record<string, unknown> = {
    corporateId: ctx.corporate._id,
    buyerType: "corporate",
  };
  if (status) filter.status = status;
  if (!canViewAllCorporateOrders(ctx)) {
    filter.userId = ctx.user._id;
  }

  const [items, total] = await Promise.all([
    OrderModel.find(filter)
      .sort({ placedAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    OrderModel.countDocuments(filter),
  ]);

  const orderIds = items.map((item) => item._id);
  const fulfillments = await FulfillmentModel.find({
    orderId: { $in: orderIds },
  }).sort({ createdAt: 1 });

  const fulfillmentsByOrderId = new Map<string, FulfillmentDoc[]>();
  for (const fulfillment of fulfillments) {
    const key = String(fulfillment.orderId);
    const list = fulfillmentsByOrderId.get(key) ?? [];
    list.push(fulfillment);
    fulfillmentsByOrderId.set(key, list);
  }

  const peopleByUserId = await loadPeopleByUserId(
    items.flatMap((item) => [
      String(item.userId),
      item.approvedByUserId ? String(item.approvedByUserId) : null,
    ]),
  );

  const publicItems = await Promise.all(
    items.map((item) =>
      toPublicOrder(
        item,
        fulfillmentsByOrderId.get(String(item._id)) ?? [],
        peopleByUserId,
      ),
    ),
  );

  return paginatedResult(
    publicItems,
    total,
    pagination.page,
    pagination.limit,
  );
}

export async function getCorporateOrder(req: Request, orderId: string) {
  const ctx = await requireCorporatePermission(req, [
    "orders.view_all",
    "orders.view_own",
    "approvals.approve",
  ]);

  const { order, fulfillments } = await loadOrderBundleOrThrow(
    ctx.corporate._id,
    orderId,
  );

  const allowed =
    canViewAllCorporateOrders(ctx) ||
    canViewOrderAsApprover(ctx) ||
    String(order.userId) === String(ctx.user._id);

  if (!allowed) {
    throw new AppError("Order not found", 404);
  }

  return toPublicOrder(order, fulfillments);
}
