import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const FULFILLMENT_STATUSES = [
  "processing",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

export const FULFILLMENT_RIDER_STATUSES = [
  "unassigned",
  "assigned",
  "en_route",
  "delivered",
] as const;

const fulfillmentLineSchema = new Schema(
  {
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
    /** Product SKU snapshot at order creation. */
    sku: {
      type: String,
      trim: true,
      default: "",
    },
    categoryName: {
      type: String,
      trim: true,
      default: "",
    },
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    unitLabel: {
      type: String,
      required: true,
      trim: true,
    },
    /** Whole Naira integer snapshot at order creation. */
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const fulfillmentRiderSchema = new Schema(
  {
    id: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    vehicle: { type: String, trim: true, default: "" },
    plate: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: FULFILLMENT_RIDER_STATUSES,
      required: true,
      default: "unassigned",
    },
    eta: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const fulfillmentSchema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    /**
     * Internal supply source. Null = Office Giant 1P allocation.
     * Not returned on buyer-facing order DTOs.
     */
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      index: true,
    },
    /** Internal only; empty for buyer APIs. */
    vendorName: {
      type: String,
      trim: true,
      default: "",
    },
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: FULFILLMENT_STATUSES,
      required: true,
      default: "processing",
      index: true,
    },
    lines: {
      type: [fulfillmentLineSchema],
      required: true,
      default: [],
    },
    itemCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    /** Whole Naira integers. */
    subtotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    discount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    shipping: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    vat: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    /** Code the buyer shares with the rider at delivery. */
    deliveryCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    rider: {
      type: fulfillmentRiderSchema,
      default: null,
    },
    estimatedDelivery: {
      type: String,
      trim: true,
      default: "",
    },
    receivedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

fulfillmentSchema.index({ orderId: 1, vendorId: 1 }, { unique: true });
fulfillmentSchema.index({ vendorId: 1, createdAt: -1 });
fulfillmentSchema.index({ corporateId: 1, createdAt: -1 });

export type FulfillmentLine = InferSchemaType<typeof fulfillmentLineSchema>;
export type FulfillmentRider = InferSchemaType<typeof fulfillmentRiderSchema>;
export type Fulfillment = InferSchemaType<typeof fulfillmentSchema> & {
  _id: Types.ObjectId;
};
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];
export type FulfillmentRiderStatus =
  (typeof FULFILLMENT_RIDER_STATUSES)[number];

export const FulfillmentModel = model("Fulfillment", fulfillmentSchema);
