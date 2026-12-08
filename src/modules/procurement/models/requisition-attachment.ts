import { Schema, model, type InferSchemaType, type Types } from "mongoose";

const requisitionAttachmentSchema = new Schema(
  {
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      required: true,
      index: true,
    },
    requisitionId: {
      type: Schema.Types.ObjectId,
      ref: "Requisition",
      required: true,
      index: true,
    },
    uploadedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    contentType: {
      type: String,
      required: true,
      trim: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

requisitionAttachmentSchema.index({
  corporateId: 1,
  requisitionId: 1,
  createdAt: -1,
});

export type RequisitionAttachment = InferSchemaType<
  typeof requisitionAttachmentSchema
> & {
  _id: Types.ObjectId;
};

export const RequisitionAttachmentModel = model(
  "RequisitionAttachment",
  requisitionAttachmentSchema,
);
