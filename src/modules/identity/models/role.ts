import { Schema, model, type InferSchemaType } from "mongoose";
import {
  PERMISSIONS,
  SUPERADMIN_PERMISSION,
  type RolePermission,
} from "../lib/permissions.js";

export const ROLE_STATUSES = ["active", "archived"] as const;
export const SYSTEM_ROLE_SLUGS = ["superadmin", "ops_admin"] as const;

const allowedPermissionValues = [...PERMISSIONS, SUPERADMIN_PERMISSION];

const roleSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 50,
      default: "",
    },
    permissions: {
      type: [
        {
          type: String,
          enum: allowedPermissionValues,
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
      enum: ROLE_STATUSES,
      required: true,
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

export type Role = InferSchemaType<typeof roleSchema> & {
  permissions: RolePermission[];
};
export type RoleStatus = (typeof ROLE_STATUSES)[number];
export type SystemRoleSlug = (typeof SYSTEM_ROLE_SLUGS)[number];

export const RoleModel = model("Role", roleSchema);
