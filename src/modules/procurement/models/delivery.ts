import { Schema, model, type InferSchemaType, type Types } from "mongoose";

/**
 * Last-mile delivery batch. Distinct from Fulfillment (vendor allocation).
 * Rider identity is a display snapshot only — there is no Rider collection yet.
 */
export const DELIVERY_STATUSES = [
  "packed",
  "accepted",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

export const DELIVERY_ASSIGNMENTS = [
  "none",
  "open",
  "direct",
  "filled",
] as const;

const deliveryLineSchema = new Schema(
  {
    fulfillmentId: {
      type: Schema.Types.ObjectId,
      ref: "Fulfillment",
      required: true,
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      trim: true,
      default: "",
    },
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false },
);

const deliverySchema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    /** 1-based sequence on the order, including cancelled batches. */
    number: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      required: true,
      default: "packed",
      index: true,
    },
    assignment: {
      type: String,
      enum: DELIVERY_ASSIGNMENTS,
      required: true,
      default: "none",
    },
    /** Display-only. Empty until a rider accepts (no Rider model). */
    riderName: {
      type: String,
      trim: true,
      default: "",
    },
    deliveryCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    lines: {
      type: [deliveryLineSchema],
      required: true,
      default: [],
    },
    itemCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
  },
);

deliverySchema.index({ orderId: 1, number: 1 }, { unique: true });
deliverySchema.index({ orderId: 1, createdAt: 1 });

export type DeliveryLine = InferSchemaType<typeof deliveryLineSchema>;
export type Delivery = InferSchemaType<typeof deliverySchema> & {
  _id: Types.ObjectId;
};
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export type DeliveryAssignment = (typeof DELIVERY_ASSIGNMENTS)[number];

export const DeliveryModel = model("Delivery", deliverySchema);
