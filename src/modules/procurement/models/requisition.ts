import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const REQUISITION_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
] as const;

export const REQUISITION_REJECTION_REASONS = [
  "out_of_budget",
  "wrong_items",
  "missing_info",
  "policy",
  "duplicate",
  "not_needed",
  "wrong_branch",
  "other",
] as const;

const requisitionLineSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    /**
     * Internal supply-partner id when sourced; null for OG 1P.
     * Not returned on buyer-facing requisition DTOs.
     */
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    /** Product SKU snapshot at add/update time. */
    sku: {
      type: String,
      trim: true,
      default: "",
    },
    /** Category display name snapshot at add/update time. */
    categoryName: {
      type: String,
      trim: true,
      default: "",
    },
    /**
     * @deprecated MoR: do not expose to buyers. Kept empty for new lines.
     */
    vendorName: {
      type: String,
      trim: true,
      default: "",
    },
    /** Primary product image URL snapshot at add/update time. */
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
    /** Whole Naira integer snapshot at add/update time. */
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
  },
  { _id: false },
);

const requisitionSchema = new Schema(
  {
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      required: true,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true,
    },
    /** Snapshot of branch name when set / last updated. */
    branchName: {
      type: String,
      required: true,
      trim: true,
    },
    createdByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: REQUISITION_STATUSES,
      required: true,
      default: "draft",
      index: true,
    },
    lines: {
      type: [requisitionLineSchema],
      default: [],
    },
    /** Sum of line quantities. */
    itemCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    /** Whole Naira integer: sum(quantity * unitPrice). */
    estimatedTotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    decidedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    decisionNote: {
      type: String,
      trim: true,
      default: "",
    },
    /** Structured reject reason code; null unless status is rejected. */
    rejectionReason: {
      type: String,
      enum: [...REQUISITION_REJECTION_REASONS, null],
      default: null,
    },
    /** Optional free-text details accompanying rejectionReason. */
    rejectionDetails: {
      type: String,
      trim: true,
      default: "",
    },
    /** Set when approve issues an Invoice; null otherwise. */
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
      index: true,
    },
    /**
     * Set when the invoice is paid and the fulfillment Order is created.
     * Null while awaiting payment.
     */
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

requisitionSchema.index({ corporateId: 1, status: 1, updatedAt: -1 });
requisitionSchema.index({ corporateId: 1, createdByUserId: 1, updatedAt: -1 });
requisitionSchema.index({ corporateId: 1, name: 1 });

export type RequisitionLine = InferSchemaType<typeof requisitionLineSchema>;
export type Requisition = InferSchemaType<typeof requisitionSchema> & {
  _id: Types.ObjectId;
};
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];
export type RequisitionRejectionReason =
  (typeof REQUISITION_REJECTION_REASONS)[number];

export const RequisitionModel = model("Requisition", requisitionSchema);
