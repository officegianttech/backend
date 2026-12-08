import { Schema, model, type InferSchemaType } from "mongoose";

const staffSessionSchema = new Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

staffSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type StaffSession = InferSchemaType<typeof staffSessionSchema>;

export const StaffSessionModel = model("StaffSession", staffSessionSchema);
