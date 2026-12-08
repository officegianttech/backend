import { Schema, model, type InferSchemaType } from "mongoose";

export const CORPORATE_STATUSES = ["active", "suspended"] as const;

const corporateSchema = new Schema(
  {
    businessName: {
      type: String,
      required: true,
      trim: true,
    },
    cacNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    taxId: {
      type: String,
      trim: true,
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    addressLine1: {
      type: String,
      trim: true,
      default: "",
    },
    city: {
      type: String,
      trim: true,
      default: "",
    },
    state: {
      type: String,
      trim: true,
      default: "",
    },
    placeId: {
      type: String,
      trim: true,
      default: null,
    },
    lat: {
      type: Number,
      default: null,
    },
    lng: {
      type: Number,
      default: null,
    },
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    onboardingCompletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: CORPORATE_STATUSES,
      required: true,
      default: "active",
    },
  },
  {
    timestamps: true,
  },
);

corporateSchema.index({ cacNumber: 1 }, { unique: true });
corporateSchema.index({ status: 1 });

export type Corporate = InferSchemaType<typeof corporateSchema>;
export type CorporateStatus = (typeof CORPORATE_STATUSES)[number];

export const CorporateModel = model("Corporate", corporateSchema);
