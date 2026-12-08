import { Schema, model, type InferSchemaType } from "mongoose";
import {
  CORPORATE_PERMISSIONS,
  type CorporatePermission,
} from "../lib/corporate-permissions.js";

export const CORPORATE_ROLE_STATUSES = ["active", "archived"] as const;

export const CORPORATE_SYSTEM_ROLE_SLUGS = [
  "administrator",
  "finance_officer",
  "approval_officer",
  "request_officer",
] as const;

const corporateRoleSchema = new Schema(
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
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    permissions: {
      type: [
        {
          type: String,
          enum: CORPORATE_PERMISSIONS,
        },
      ],
      required: true,
      default: [],
    },
    isSystem: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: CORPORATE_ROLE_STATUSES,
      required: true,
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

corporateRoleSchema.index({ corporateId: 1, slug: 1 }, { unique: true });
corporateRoleSchema.index({ corporateId: 1, status: 1 });

export type CorporateRole = InferSchemaType<typeof corporateRoleSchema> & {
  permissions: CorporatePermission[];
};
export type CorporateRoleStatus = (typeof CORPORATE_ROLE_STATUSES)[number];
export type CorporateSystemRoleSlug =
  (typeof CORPORATE_SYSTEM_ROLE_SLUGS)[number];

export const CorporateRoleModel = model("CorporateRole", corporateRoleSchema);
