import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const CATEGORY_STATUSES = ["active", "archived"] as const;
export const CATEGORY_LEVELS = [1, 2] as const;

const categorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },
    level: {
      type: Number,
      enum: CATEGORY_LEVELS,
      required: true,
    },
    sortOrder: {
      type: Number,
      required: true,
      default: 0,
    },
    status: {
      type: String,
      enum: CATEGORY_STATUSES,
      required: true,
      default: "active",
    },
  },
  {
    timestamps: true,
  },
);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ parentId: 1, sortOrder: 1 });
categorySchema.index({ status: 1, level: 1 });

export type Category = InferSchemaType<typeof categorySchema> & {
  _id: Types.ObjectId;
};
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];
export type CategoryLevel = (typeof CATEGORY_LEVELS)[number];

export const CategoryModel = model("Category", categorySchema);
