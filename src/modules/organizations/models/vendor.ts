import { Schema, model, type InferSchemaType } from "mongoose";

export const VENDOR_STATUSES = [
  "onboarding",
  "pending_review",
  "approved",
  "action_required",
  "rejected",
  "suspended",
] as const;

export const VENDOR_KYC_STATUSES = ["pending", "verified", "failed"] as const;

export const VENDOR_ONBOARDING_STEPS = [
  "company",
  "bank",
  "hubs",
  "verification",
  "review",
] as const;

export const VENDOR_DOCUMENT_IDS = [
  "doc-cac",
  "doc-tin",
  "doc-director",
  "doc-bank",
] as const;

const vendorKycSchema = new Schema(
  {
    provider: {
      type: String,
      required: true,
      trim: true,
    },
    reference: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: VENDOR_KYC_STATUSES,
      required: true,
      default: "pending",
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const addressSchema = new Schema(
  {
    line1: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
  },
  { _id: false },
);

const pickupCenterSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    addressLine1: {
      type: String,
      required: true,
      trim: true,
    },
    placeId: {
      type: String,
      trim: true,
    },
    lat: {
      type: Number,
    },
    lng: {
      type: Number,
    },
  },
  { _id: false },
);

const onboardingDocumentSchema = new Schema(
  {
    id: {
      type: String,
      enum: VENDOR_DOCUMENT_IDS,
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    uploadedAt: {
      type: Date,
      required: true,
    },
  },
  { _id: false },
);

const vendorSchema = new Schema(
  {
    tradingName: {
      type: String,
      required: true,
      trim: true,
    },
    legalName: {
      type: String,
      trim: true,
    },
    registrationNumber: {
      type: String,
      trim: true,
    },
    taxId: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    address: {
      type: addressSchema,
      default: undefined,
    },
    hubIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Hub" }],
      default: [],
    },
    pickupCenters: {
      type: [pickupCenterSchema],
      default: [],
    },
    documents: {
      type: [onboardingDocumentSchema],
      default: [],
    },
    completedSteps: {
      type: [
        {
          type: String,
          enum: VENDOR_ONBOARDING_STEPS,
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: VENDOR_STATUSES,
      required: true,
      default: "onboarding",
    },
    submittedAt: {
      type: Date,
      default: null,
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
    reviewNote: {
      type: String,
      trim: true,
    },
    kyc: {
      type: vendorKycSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
  },
);

vendorSchema.index(
  { registrationNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { registrationNumber: { $type: "string" } },
  },
);

vendorSchema.index(
  { taxId: 1 },
  {
    unique: true,
    partialFilterExpression: { taxId: { $type: "string" } },
  },
);

vendorSchema.index({ status: 1 });
vendorSchema.index(
  { "kyc.provider": 1, "kyc.reference": 1 },
  {
    unique: true,
    partialFilterExpression: { "kyc.reference": { $type: "string" } },
  },
);

export type Vendor = InferSchemaType<typeof vendorSchema>;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];
export type VendorKycStatus = (typeof VENDOR_KYC_STATUSES)[number];
export type VendorOnboardingStep = (typeof VENDOR_ONBOARDING_STEPS)[number];
export type VendorDocumentId = (typeof VENDOR_DOCUMENT_IDS)[number];

export const VendorModel = model("Vendor", vendorSchema);
