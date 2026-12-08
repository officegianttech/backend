import { Schema, model, type InferSchemaType, type Types } from "mongoose";

const newsletterSubscriptionSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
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

newsletterSubscriptionSchema.index({ email: 1 }, { unique: true });
newsletterSubscriptionSchema.index({ ip: 1, createdAt: -1 });

export type NewsletterSubscription = InferSchemaType<
  typeof newsletterSubscriptionSchema
> & {
  _id: Types.ObjectId;
};

export const NewsletterSubscriptionModel = model(
  "NewsletterSubscription",
  newsletterSubscriptionSchema,
);
