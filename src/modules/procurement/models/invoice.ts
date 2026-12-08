import { randomInt } from "node:crypto";
import { Schema, model, type InferSchemaType, type Types } from "mongoose";

/** Persisted lifecycle only — overdue is derived from dueDate at read time. */
export const INVOICE_STATUSES = ["unpaid", "paid", "cancelled"] as const;

export const DEFAULT_INVOICE_PAYMENT_TERMS_DAYS = 0;

const invoiceLineSchema = new Schema(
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
  },
  { _id: false },
);

const invoiceBillToSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    branchLabel: { type: String, required: true, trim: true },
    line1: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const invoiceSchema = new Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      required: true,
      index: true,
    },
    /** Source requisition — required. Order is created only after payment. */
    requisitionId: {
      type: Schema.Types.ObjectId,
      ref: "Requisition",
      required: true,
    },
    /** Set when payment clears and the fulfillment order is created. */
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    issuedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: INVOICE_STATUSES,
      required: true,
      default: "unpaid",
      index: true,
    },
    issuedAt: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    paidAt: { type: Date, default: null },
    /** Verified amount on the settling payment (naira). 0 until paid. */
    amountReceived: { type: Number, required: true, min: 0, default: 0 },
    /** max(0, amountReceived − total). Ops refund/credit. */
    overpaymentAmount: { type: Number, required: true, min: 0, default: 0 },
    /** Payment that cleared this invoice. Used to ignore duplicate charges. */
    paidPaymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    paymentTermsDays: {
      type: Number,
      required: true,
      min: 0,
      default: DEFAULT_INVOICE_PAYMENT_TERMS_DAYS,
    },
    billTo: { type: invoiceBillToSchema, required: true },
    lines: { type: [invoiceLineSchema], default: [] },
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
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

invoiceSchema.index(
  { invoiceNumber: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);
invoiceSchema.index(
  { requisitionId: 1 },
  {
    unique: true,
    partialFilterExpression: { requisitionId: { $type: "objectId" } },
  },
);
invoiceSchema.index({ corporateId: 1, status: 1, issuedAt: -1 });

export type InvoiceLine = InferSchemaType<typeof invoiceLineSchema>;
export type Invoice = InferSchemaType<typeof invoiceSchema> & {
  _id: Types.ObjectId;
};
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type InvoiceDoc = Invoice & { createdAt: Date; updatedAt: Date };

export const InvoiceModel = model("Invoice", invoiceSchema);

export function createInvoiceNumber(date = new Date()) {
  const year = date.getFullYear();
  const seq = String(randomInt(100_000, 1_000_000));
  return `OG-INV-${year}-${seq}`;
}
