import { Schema, model, type InferSchemaType } from "mongoose";

export const VENDOR_BANK_ACCOUNT_STATUSES = ["pending", "verified"] as const;

const vendorBankAccountSchema = new Schema(
  {
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
    },
    bankName: {
      type: String,
      required: true,
      trim: true,
    },
    bankCode: {
      type: String,
      required: true,
      trim: true,
    },
    accountName: {
      type: String,
      required: true,
      trim: true,
    },
    accountNumber: {
      type: String,
      required: true,
      trim: true,
    },
    currency: {
      type: String,
      required: true,
      default: "NGN",
      uppercase: true,
      trim: true,
    },
    isPrimary: {
      type: Boolean,
      required: true,
      default: true,
    },
    status: {
      type: String,
      enum: VENDOR_BANK_ACCOUNT_STATUSES,
      required: true,
      default: "pending",
    },
    paystackRecipientCode: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

vendorBankAccountSchema.index({ vendorId: 1, accountNumber: 1 }, { unique: true });
vendorBankAccountSchema.index(
  { vendorId: 1, isPrimary: 1 },
  {
    unique: true,
    partialFilterExpression: { isPrimary: true },
  },
);
vendorBankAccountSchema.index(
  { paystackRecipientCode: 1 },
  {
    unique: true,
    partialFilterExpression: { paystackRecipientCode: { $type: "string" } },
  },
);

export type VendorBankAccount = InferSchemaType<typeof vendorBankAccountSchema>;
export type VendorBankAccountStatus =
  (typeof VENDOR_BANK_ACCOUNT_STATUSES)[number];

export const VendorBankAccountModel = model(
  "VendorBankAccount",
  vendorBankAccountSchema,
);
