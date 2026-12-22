import type { Request } from "express";
import type { HydratedDocument } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  deriveMarketplaceTrackStatus,
  paidByLabel,
  type TrackCurrentStatus,
  type TrackStep,
} from "../lib/marketplace-track-status.js";
import { DeliveryModel, type Delivery } from "../models/delivery.js";
import { FulfillmentModel } from "../models/fulfillment.js";
import { OrderModel } from "../models/order.js";
import { PaymentModel } from "../models/payment.js";

type DeliveryDoc = HydratedDocument<Delivery> & {
  createdAt: Date;
  updatedAt: Date;
};

const NOT_FOUND_MESSAGE =
  "We could not find an order with those details.";

const trackOrderSchema = z.object({
  orderNumber: z.string().trim().min(1, "Order number is required"),
  email: z.email("Enter a valid email"),
});

export type TrackedMarketplaceOrderLine = {
  productId: string;
  name: string;
  imageUrl: string;
  quantity: number;
  lineTotal: number;
};

export type TrackedMarketplaceOrder = {
  orderNumber: string;
  placedAt: string;
  paidBy: string;
  channel: string;
  currentStatus: TrackCurrentStatus;
  steps: TrackStep[];
  buyerName: string;
  phone: string;
  notes: string;
  deliveryAddress: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    phone: string;
  };
  lines: TrackedMarketplaceOrderLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  currency: string;
};

export async function trackMarketplaceOrder(
  req: Request,
): Promise<TrackedMarketplaceOrder> {
  const data = trackOrderSchema.parse(req.body);
  const orderNumber = data.orderNumber.toUpperCase();
  const email = data.email.trim().toLowerCase();

  const order = await OrderModel.findOne({
    orderNumber,
    buyerType: "individual",
    "buyer.email": email,
  });

  if (!order) {
    throw new AppError(NOT_FOUND_MESSAGE, 404);
  }

  const [fulfillments, deliveries, payment] = await Promise.all([
    FulfillmentModel.find({ orderId: order._id }).sort({ createdAt: 1 }),
    DeliveryModel.find({ orderId: order._id }).sort({ createdAt: 1 }),
    order.paymentId
      ? PaymentModel.findById(order.paymentId)
      : PaymentModel.findOne({ orderId: order._id }).sort({ initiatedAt: -1 }),
  ]);

  const timeline = deriveMarketplaceTrackStatus({
    orderStatus: order.status,
    placedAt: order.placedAt,
    settledAt: payment?.settledAt ?? null,
    deliveries: (deliveries as DeliveryDoc[]).map((delivery) => ({
      status: delivery.status,
      createdAt: delivery.createdAt,
      updatedAt: delivery.updatedAt,
    })),
  });

  const channel = payment?.channel?.trim() || "";
  const firstName = order.buyer?.firstName?.trim() || "";
  const lastName = order.buyer?.lastName?.trim() || "";
  const buyerName = `${firstName} ${lastName}`.trim();
  const lines = fulfillments.flatMap((fulfillment) =>
    fulfillment.lines.map((line) => ({
      productId: String(line.productId),
      name: line.name,
      imageUrl: line.imageUrl ?? "",
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
  );

  return {
    orderNumber: order.orderNumber,
    placedAt: new Date(order.placedAt).toISOString(),
    paidBy: paidByLabel(channel),
    channel,
    currentStatus: timeline.currentStatus,
    steps: timeline.steps,
    buyerName,
    phone: order.buyer?.phone?.trim() || order.deliveryAddress.phone || "",
    notes: order.notes?.trim() || "",
    deliveryAddress: {
      line1: order.deliveryAddress.line1,
      line2: order.deliveryAddress.line2 ?? "",
      city: order.deliveryAddress.city ?? "",
      state: order.deliveryAddress.state ?? "",
      phone: order.deliveryAddress.phone ?? "",
    },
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
