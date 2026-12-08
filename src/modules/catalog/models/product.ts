import { Schema, model, type InferSchemaType, type Types } from "mongoose";

/** Single listing lifecycle status. */
export const PRODUCT_STATUSES = [
  "inactive",
  "pending_review",
  "active",
  "rejected",
] as const;

export const PRODUCT_UNITS = [
  "each",
  "pack",
  "box",
  "case",
  "ream",
  "carton",
  "set",
] as const;

export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const PRODUCT_UNIT_LABELS: Record<ProductUnit, string> = {
  each: "Each",
  pack: "Pack",
  box: "Box",
  case: "Case",
  ream: "Ream",
  carton: "Carton",
  set: "Set",
};

export const UNITS_WITH_PACK_SIZE = [
  "pack",
  "box",
  "case",
  "carton",
  "set",
] as const satisfies readonly ProductUnit[];

/** Structured rejection reasons for listing review. */
export const PRODUCT_REJECT_REASONS = [
  "unclear_images",
  "incorrect_category",
  "pricing_issue",
  "incomplete_description",
  "policy_violation",
  "other",
] as const;

export const PRODUCT_REJECT_REASON_LABELS: Record<
  (typeof PRODUCT_REJECT_REASONS)[number],
  string
> = {
  unclear_images: "Unclear or missing product images",
  incorrect_category: "Incorrect category",
  pricing_issue: "Pricing issue",
  incomplete_description: "Incomplete or unclear description",
  policy_violation: "Does not meet marketplace policies",
  other: "Other",
};

const productSchema = new Schema(
  {
    /**
     * Supply partner for sourced catalog items.
     * Null = Office Giant 1P listing (no partner).
     * Never expose partner identity on buyer-facing surfaces.
     */
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    /** Must reference an active L2 category. */
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      enum: PRODUCT_UNITS,
      required: true,
      default: "each",
    },
    /** Items contained in one sell unit (e.g. pack of 50 → 50). */
    unitsPerSell: {
      type: Number,
      default: null,
      min: 1,
    },
    /** Denormalized display label generated from unit + unitsPerSell. */
    unitLabel: {
      type: String,
      required: true,
      trim: true,
      default: "Each",
    },
    /** Whole Naira integer (₦1,500 → 1500). */
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    compareAtPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    /** Inclusive sale window start (YYYY-MM-DD). */
    saleStartsAt: {
      type: String,
      default: null,
      trim: true,
    },
    /** Inclusive sale window end (YYYY-MM-DD). */
    saleEndsAt: {
      type: String,
      default: null,
      trim: true,
    },
    /** Vendor-only cost in whole Naira. Never shown to buyers. */
    costPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    minOrderQty: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      min: 1,
      default: 20,
    },
    images: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: PRODUCT_STATUSES,
      required: true,
      default: "inactive",
    },
    /** Structured rejection reason when status is rejected. */
    reviewReason: {
      type: String,
      enum: PRODUCT_REJECT_REASONS,
    },
    /** Optional free-text details for the vendor (required when reason is other). */
    reviewNote: {
      type: String,
      trim: true,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    leadTimeDays: {
      type: Number,
      required: true,
      min: 0,
      default: 1,
    },
    stock: {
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

productSchema.index(
  { vendorId: 1, sku: 1 },
  { unique: true },
);
productSchema.index({ vendorId: 1, status: 1, updatedAt: -1 });
productSchema.index({ categoryId: 1 });
productSchema.index({ status: 1, updatedAt: -1 });

export type Product = InferSchemaType<typeof productSchema> & {
  _id: Types.ObjectId;
};
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type ProductRejectReason = (typeof PRODUCT_REJECT_REASONS)[number];

export const ProductModel = model("Product", productSchema);
