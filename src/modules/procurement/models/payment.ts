import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const PAYMENT_STATUSES = [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "cancelled",
] as const;

export const PAYMENT_METHODS = ["paystack"] as const;

export const PAYMENT_SOURCES = ["invoice", "marketplace_checkout"] as const;

const paymentSchema = new Schema(
  {
    source: {
      type: String,
      enum: PAYMENT_SOURCES,
      required: true,
      default: "invoice",
      index: true,
    },
    /** Shopper or the user who initiated an invoice payment. */
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      default: null,
      index: true,
    },
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
      index: true,
    },
    checkoutId: {
      type: Schema.Types.ObjectId,
      ref: "MarketplaceCheckout",
      default: null,
      index: true,
    },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    /** Amount we initialized with Paystack (whole naira). */
    amount: { type: Number, required: true, min: 0 },
    /** Amount Paystack confirmed, in naira. 0 until verified. */
    verifiedAmount: { type: Number, required: true, min: 0, default: 0 },
    verifiedCurrency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    /** max(0, verifiedAmount − amount). 0 on exact match or failed verify. */
    overpaymentAmount: { type: Number, required: true, min: 0, default: 0 },
    currency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: "NGN",
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
      default: "paystack",
    },
    /** Paystack `channel` as returned on verify (e.g. card, bank, ussd). */
    channel: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: "pending",
      index: true,
    },
    /** App-owned reference (e.g. Paystack reference). */
    reference: {
      type: String,
      required: true,
      trim: true,
    },
    providerReference: {
      type: String,
      trim: true,
      default: "",
    },
    customerEmail: {
      type: String,
      trim: true,
      default: "",
    },
    initiatedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    initiatedAt: { type: Date, required: true },
    settledAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

paymentSchema.index(
  { reference: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);
paymentSchema.index({ corporateId: 1, invoiceId: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });

export type Payment = InferSchemaType<typeof paymentSchema> & {
  _id: Types.ObjectId;
};
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentSource = (typeof PAYMENT_SOURCES)[number];
export type PaymentDoc = Payment & { createdAt: Date; updatedAt: Date };

export const PaymentModel = model("Payment", paymentSchema);
