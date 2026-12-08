import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireCorporate } from "../../identity/lib/require-corporate.js";
import { isCorporateOwner } from "./corporate-ownership.js";
import { ensureCorporateRbac } from "../services/corporate-rbac-bootstrap.js";

export async function requireCorporateOwner(req: Request) {
  const ctx = await requireCorporate(req);
  const bootstrapped = await ensureCorporateRbac(ctx);
  const corporate = bootstrapped.corporate;
  const membership = bootstrapped.membership;

  if (!isCorporateOwner(corporate, ctx.user._id)) {
    throw new AppError("Only the workspace owner can perform this action", 403);
  }

  return { ...ctx, corporate, membership };
}
