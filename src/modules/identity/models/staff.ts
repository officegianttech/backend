import { Schema, model, type InferSchemaType } from "mongoose";

export const STAFF_STATUSES = ["active", "disabled", "invited"] as const;

const staffSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      select: false,
      default: null,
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
    status: {
      type: String,
      enum: STAFF_STATUSES,
      required: true,
      default: "active",
      index: true,
    },
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: true,
      index: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export type Staff = InferSchemaType<typeof staffSchema>;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const StaffModel = model("Staff", staffSchema);
