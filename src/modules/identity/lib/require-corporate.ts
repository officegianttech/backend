import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { CorporateModel } from "../../organizations/models/corporate.js";
import { findActiveSession, readSessionToken } from "./session-cookie.js";
import { MembershipModel } from "../models/membership.js";
import { UserModel } from "../models/user.js";

export async function requireCorporate(req: Request) {
  const session = await findActiveSession(readSessionToken(req));
  if (!session) {
    throw new AppError("Not authenticated", 401);
  }

  const user = await UserModel.findById(session.userId);
  if (!user || user.status !== "active") {
    throw new AppError("Not authenticated", 401);
  }

  const membership = await MembershipModel.findOne({
    userId: user._id,
    orgType: "corporate",
    status: "active",
  });

  if (!membership) {
    throw new AppError("Corporate account required", 403);
  }

  const corporate = await CorporateModel.findById(membership.orgId);
  if (!corporate || corporate.status !== "active") {
    throw new AppError("Corporate account required", 403);
  }

  return { user, membership, corporate };
}
