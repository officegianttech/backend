import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { createDeliveryCode } from "../lib/order-from-requisition.js";
import {
  allocatedQtyByLine,
  deliveryLineKey,
  remainingQty,
} from "../lib/delivery-allocation.js";
import {
  DELIVERY_ASSIGNMENTS,
  DELIVERY_STATUSES,
  DeliveryModel,
  type Delivery,
  type DeliveryAssignment,
  type DeliveryStatus,
} from "../models/delivery.js";
import { FulfillmentModel } from "../models/fulfillment.js";
import { OrderModel } from "../models/order.js";

const objectIdString = z
  .string()
  .trim()
  .min(1)
  .refine((value) => Types.ObjectId.isValid(value), "Invalid id");

const createDeliverySchema = z.object({
  lines: z
    .array(
      z.object({
        fulfillmentId: objectIdString,
        productId: objectIdString,
        quantity: z.number().int().min(1),
      }),
    )
    .min(1, "Select at least one item"),
});

export type PublicAdminDeliveryLine = {
  fulfillmentId: string;
  productId: string;
  name: string;
  sku: string;
  imageUrl: string;
  quantity: number;
};

export type PublicAdminDelivery = {
  id: string;
  orderId: string;
  number: number;
  status: DeliveryStatus;
  assignment: DeliveryAssignment;
  riderName: string;
  deliveryCode: string;
  lines: PublicAdminDeliveryLine[];
  itemCount: number;
  createdAt: string;
  updatedAt: string;
};

export function toPublicAdminDelivery(
  doc: Delivery & { createdAt: Date; updatedAt: Date },
): PublicAdminDelivery {
  return {
    id: String(doc._id),
    orderId: String(doc.orderId),
    number: doc.number,
    status: doc.status as DeliveryStatus,
    assignment: doc.assignment as DeliveryAssignment,
    riderName: doc.riderName?.trim() || "",
    deliveryCode: doc.deliveryCode,
    lines: (doc.lines ?? []).map((line) => ({
      fulfillmentId: String(line.fulfillmentId),
      productId: String(line.productId),
      name: line.name,
      sku: line.sku?.trim() || "",
      imageUrl: line.imageUrl?.trim() || "",
      quantity: line.quantity,
    })),
    itemCount: doc.itemCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listDeliveriesForOrder(
  orderId: Types.ObjectId,
): Promise<PublicAdminDelivery[]> {
  const docs = await DeliveryModel.find({ orderId }).sort({ number: 1 });
  return docs.map((doc) => toPublicAdminDelivery(doc));
}

function mergeInputLines(
  lines: Array<{ fulfillmentId: string; productId: string; quantity: number }>,
) {
  const merged = new Map<
    string,
    { fulfillmentId: string; productId: string; quantity: number }
  >();
  for (const line of lines) {
    const key = deliveryLineKey(line.fulfillmentId, line.productId);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      merged.set(key, { ...line });
    }
  }
  return [...merged.values()];
}

export async function createAdminDelivery(
  orderId: string,
  rawBody: unknown,
): Promise<PublicAdminDelivery> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError("Order not found", 404);
  }

  const body = createDeliverySchema.parse(rawBody);
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  if (order.status === "cancelled") {
    throw new AppError("Cannot create a delivery on a cancelled order", 409);
  }

  const orderObjectId = order._id;
  const [fulfillments, existing] = await Promise.all([
    FulfillmentModel.find({ orderId: orderObjectId }),
    DeliveryModel.find({ orderId: orderObjectId }).select(
      "status lines number",
    ),
  ]);

  const fulfillmentById = new Map(
    fulfillments.map((doc) => [String(doc._id), doc]),
  );
  const allocated = allocatedQtyByLine(
    existing.map((doc) => ({
      status: doc.status,
      lines: (doc.lines ?? []).map((line) => ({
        fulfillmentId: String(line.fulfillmentId),
        productId: String(line.productId),
        quantity: line.quantity,
      })),
    })),
  );

  const snapshotLines: Array<{
    fulfillmentId: Types.ObjectId;
    productId: Types.ObjectId;
    name: string;
    sku: string;
    imageUrl: string;
    quantity: number;
  }> = [];

  for (const input of mergeInputLines(body.lines)) {
    const fulfillment = fulfillmentById.get(input.fulfillmentId);
    if (!fulfillment) {
      throw new AppError("Item is not on this order", 400);
    }
    const source = (fulfillment.lines ?? []).find(
      (line) => String(line.productId) === input.productId,
    );
    if (!source) {
      throw new AppError("Item is not on this order", 400);
    }

    const key = deliveryLineKey(input.fulfillmentId, input.productId);
    const remaining = remainingQty(
      source.quantity,
      allocated.get(key) ?? 0,
    );
    if (input.quantity > remaining) {
      throw new AppError(
        remaining === 0
          ? `${source.name} has already been added to a delivery batch`
          : `${source.name} only has ${remaining} remaining`,
        400,
      );
    }

    snapshotLines.push({
      fulfillmentId: fulfillment._id,
      productId: source.productId,
      name: source.name,
      sku: source.sku?.trim() || "",
      imageUrl: source.imageUrl?.trim() || "",
      quantity: input.quantity,
    });
  }

  const nextNumber =
    existing.reduce((max, doc) => Math.max(max, doc.number), 0) + 1;
  const itemCount = snapshotLines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );

  const created = await DeliveryModel.create({
    orderId: orderObjectId,
    number: nextNumber,
    status: DELIVERY_STATUSES[0],
    assignment: DELIVERY_ASSIGNMENTS[0],
    riderName: "",
    deliveryCode: createDeliveryCode(),
    lines: snapshotLines,
    itemCount,
  });

  return toPublicAdminDelivery(created);
}
