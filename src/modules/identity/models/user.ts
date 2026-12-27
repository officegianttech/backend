import { Schema, model, type InferSchemaType } from "mongoose";

export const USER_STATUSES = ["active", "disabled"] as const;

const userSchema = new Schema(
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
      required: true,
      select: false,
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
    phone: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      required: true,
      default: "active",
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    emailVerifyTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    emailVerifyExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    emailVerifySentAt: {
      type: Date,
      default: null,
    },
    passwordResetCodeHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    passwordResetSentAt: {
      type: Date,
      default: null,
      select: false,
    },
    passwordResetFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetTokenExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
  },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserStatus = (typeof USER_STATUSES)[number];

export const UserModel = model("User", userSchema);
