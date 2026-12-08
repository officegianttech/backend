import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const MARKETPLACE_CHECKOUT_STATUSES = [
  "pending",
  "processing",
  "paid",
  "failed",
  "expired",
  "cancelled",
] as const;

export const MARKETPLACE_CHECKOUT_HOLD_MS = 30 * 60 * 1000;

const checkoutBuyerSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    company: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const checkoutAddressSchema = new Schema(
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

const checkoutLineSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: "" },
    categoryName: { type: String, trim: true, default: "" },
    imageUrl: { type: String, trim: true, default: "" },
    unit: { type: String, required: true, trim: true },
    unitLabel: { type: String, required: true, trim: true },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
    },
    vendorName: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const checkoutHoldSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const marketplaceCheckoutSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: MARKETPLACE_CHECKOUT_STATUSES,
      required: true,
      default: "pending",
      index: true,
    },
    buyer: {
      type: checkoutBuyerSchema,
      required: true,
    },
    deliveryAddress: {
      type: checkoutAddressSchema,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    lines: {
      type: [checkoutLineSchema],
      required: true,
      default: [],
    },
    holds: {
      type: [checkoutHoldSchema],
      required: true,
      default: [],
    },
    stockHeld: {
      type: Boolean,
      required: true,
      default: false,
    },
    itemCount: { type: Number, required: true, min: 0, default: 0 },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    shipping: { type: Number, required: true, min: 0, default: 0 },
    vat: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0, default: 0 },
    currency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: "NGN",
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    paymentReference: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    failureReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

marketplaceCheckoutSchema.index({ userId: 1, status: 1, createdAt: -1 });

export type MarketplaceCheckout = InferSchemaType<
  typeof marketplaceCheckoutSchema
> & {
  _id: Types.ObjectId;
};
export type MarketplaceCheckoutStatus =
  (typeof MARKETPLACE_CHECKOUT_STATUSES)[number];
export type MarketplaceCheckoutDoc = MarketplaceCheckout & {
  createdAt: Date;
  updatedAt: Date;
};

export const MarketplaceCheckoutModel = model(
  "MarketplaceCheckout",
  marketplaceCheckoutSchema,
);
