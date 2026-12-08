import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireCorporate } from "../../identity/lib/require-corporate.js";
import {
  hasCorporatePermission,
  type CorporatePermission,
} from "./corporate-permissions.js";
import { isCorporateOwner } from "./corporate-ownership.js";
import { CorporateRoleModel } from "../models/corporate-role.js";
import { ensureCorporateRbac } from "../services/corporate-rbac-bootstrap.js";

export async function requireCorporatePermission(
  req: Request,
  required: CorporatePermission | CorporatePermission[],
) {
  const ctx = await requireCorporate(req);
  const bootstrapped = await ensureCorporateRbac(ctx);
  const corporate = bootstrapped.corporate;
  const membership = bootstrapped.membership;
  const isOwner = isCorporateOwner(corporate, ctx.user._id);

  if (isOwner) {
    return { ...ctx, corporate, membership, isOwner: true as const };
  }

  if (!membership.roleId) {
    throw new AppError("Corporate role required", 403);
  }

  const role = await CorporateRoleModel.findById(membership.roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Corporate role required", 403);
  }

  const requiredList = Array.isArray(required) ? required : [required];
  const allowed = requiredList.some((permission) =>
    hasCorporatePermission(role.permissions, permission),
  );

  if (!allowed) {
    throw new AppError("You do not have permission for this action", 403);
  }

  return { ...ctx, corporate, membership, role, isOwner: false as const };
}
