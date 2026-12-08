import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const ORDER_BUYER_TYPES = ["corporate", "individual"] as const;

export const ORDER_STATUSES = [
  "processing",
  "partially_fulfilled",
  "fulfilled",
  "cancelled",
] as const;

const orderDeliveryAddressSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },
  { _id: false },
);

const orderBuyerSchema = new Schema(
  {
    firstName: { type: String, trim: true, default: "" },
    lastName: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    company: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    buyerType: {
      type: String,
      enum: ORDER_BUYER_TYPES,
      required: true,
      index: true,
    },
    /** Requester (corporate) or buyer (individual). */
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      default: null,
      index: true,
    },
    /** Set when created from a corporate requisition approve. */
    requisitionId: {
      type: Schema.Types.ObjectId,
      ref: "Requisition",
      default: null,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    approvedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvalNote: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: "processing",
      index: true,
    },
    checkoutId: {
      type: Schema.Types.ObjectId,
      ref: "MarketplaceCheckout",
      default: null,
      index: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    buyer: {
      type: orderBuyerSchema,
      default: () => ({}),
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    deliveryAddress: {
      type: orderDeliveryAddressSchema,
      required: true,
    },
    /** Whole Naira integers. */
    itemCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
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
    placedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index(
  { requisitionId: 1 },
  {
    unique: true,
    partialFilterExpression: { requisitionId: { $type: "objectId" } },
  },
);
orderSchema.index({ corporateId: 1, placedAt: -1 });
orderSchema.index({ userId: 1, placedAt: -1 });

export type OrderDeliveryAddress = InferSchemaType<
  typeof orderDeliveryAddressSchema
>;
export type Order = InferSchemaType<typeof orderSchema> & {
  _id: Types.ObjectId;
};
export type OrderBuyerType = (typeof ORDER_BUYER_TYPES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const OrderModel = model("Order", orderSchema);
