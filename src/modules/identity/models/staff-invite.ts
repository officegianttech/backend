import { Schema, model, type InferSchemaType } from "mongoose";

const staffInviteSchema = new Schema(
  {
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    invitedByStaffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

staffInviteSchema.index({ staffId: 1, consumedAt: 1, revokedAt: 1 });

export type StaffInvite = InferSchemaType<typeof staffInviteSchema>;

export const StaffInviteModel = model("StaffInvite", staffInviteSchema);
