import { Schema, model, type InferSchemaType } from "mongoose";

export const BRANCH_STATUSES = ["active", "inactive"] as const;

const branchSchema = new Schema(
  {
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    /** Formatted street address (e.g. from Google Places). */
    line1: {
      type: String,
      required: true,
      trim: true,
    },
    /** Optional unit / floor / suite. */
    line2: {
      type: String,
      trim: true,
      default: "",
    },
    /** Locality from Places when available; may be empty. */
    city: {
      type: String,
      trim: true,
      default: "",
    },
    /** Admin area from Places when available; may be empty. */
    state: {
      type: String,
      trim: true,
      default: "",
    },
    phone: {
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
    isPrimary: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: BRANCH_STATUSES,
      required: true,
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

branchSchema.index({ corporateId: 1, status: 1 });
branchSchema.index(
  { corporateId: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export type Branch = InferSchemaType<typeof branchSchema>;
export type BranchStatus = (typeof BRANCH_STATUSES)[number];

export const BranchModel = model("Branch", branchSchema);
