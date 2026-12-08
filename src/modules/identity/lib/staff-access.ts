import type { HydratedDocument } from "mongoose";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  hasPermission,
  type Permission,
  type RolePermission,
} from "./permissions.js";
import { RoleModel, type Role } from "../models/role.js";
import type { Staff } from "../models/staff.js";

export type PublicRole = {
  id: string;
  name: string;
  slug: string;
  permissions: RolePermission[];
};

export type StaffAccess = {
  staff: HydratedDocument<Staff>;
  role: HydratedDocument<Role>;
  permissions: RolePermission[];
};

export function toPublicRole(role: {
  id: string;
  name: string;
  slug: string;
  permissions: string[];
}): PublicRole {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    permissions: role.permissions as RolePermission[],
  };
}

export async function resolveStaffAccess(
  staff: HydratedDocument<Staff>,
): Promise<StaffAccess> {
  const role = await RoleModel.findById(staff.roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Staff role is missing or inactive", 403);
  }

  return {
    staff,
    role,
    permissions: role.permissions as RolePermission[],
  };
}

export function staffHasPermission(
  access: StaffAccess,
  permission: Permission,
): boolean {
  return hasPermission(access.permissions, permission);
}
