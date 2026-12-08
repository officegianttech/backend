import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const INQUIRY_SOURCES = ["book-a-demo"] as const;

export const INQUIRY_STATUSES = [
  "new",
  "contacted",
  "closed",
  "spam",
] as const;

export const INQUIRY_HEAR_ABOUT_US = [
  "search_engine",
  "social_media",
  "referral",
  "email_newsletter",
  "other",
] as const;

const inquirySchema = new Schema(
  {
    source: {
      type: String,
      enum: INQUIRY_SOURCES,
      required: true,
      default: "book-a-demo",
    },
    status: {
      type: String,
      enum: INQUIRY_STATUSES,
      required: true,
      default: "new",
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
    },
    company: {
      type: String,
      trim: true,
      default: null,
    },
    hearAboutUs: {
      type: String,
      enum: INQUIRY_HEAR_ABOUT_US,
      required: true,
    },
    newsletter: {
      type: Boolean,
      required: true,
      default: false,
    },
    newsletterConsentedAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: null,
    },
    reviewedByStaffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    ip: {
      type: String,
      trim: true,
      default: "",
      select: false,
    },
    userAgent: {
      type: String,
      trim: true,
      default: "",
      select: false,
    },
  },
  {
    timestamps: true,
  },
);

inquirySchema.index({ email: 1, createdAt: -1 });
inquirySchema.index({ ip: 1, createdAt: -1 });
inquirySchema.index({ status: 1, createdAt: -1 });

export type Inquiry = InferSchemaType<typeof inquirySchema> & {
  _id: Types.ObjectId;
};
export type InquirySource = (typeof INQUIRY_SOURCES)[number];
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export type InquiryHearAboutUs = (typeof INQUIRY_HEAR_ABOUT_US)[number];

export const InquiryModel = model("Inquiry", inquirySchema);
