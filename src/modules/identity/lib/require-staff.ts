import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import type { Permission } from "./permissions.js";
import {
  resolveStaffAccess,
  staffHasPermission,
  type StaffAccess,
} from "./staff-access.js";
import {
  findActiveStaffSession,
  readStaffSessionToken,
} from "./staff-session-cookie.js";
import { StaffModel } from "../models/staff.js";

export async function requireStaff(req: Request): Promise<StaffAccess> {
  const session = await findActiveStaffSession(readStaffSessionToken(req));
  if (!session) {
    throw new AppError("Not authenticated", 401);
  }

  const staff = await StaffModel.findById(session.staffId);
  if (!staff || staff.status !== "active") {
    throw new AppError("Not authenticated", 401);
  }

  return resolveStaffAccess(staff);
}

export async function requirePermission(
  req: Request,
  permission: Permission,
): Promise<StaffAccess> {
  const access = await requireStaff(req);
  if (!staffHasPermission(access, permission)) {
    throw new AppError("Permission denied", 403);
  }
  return access;
}
