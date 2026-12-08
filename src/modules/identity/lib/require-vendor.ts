import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import { findActiveSession, readSessionToken } from "./session-cookie.js";
import { MembershipModel } from "../models/membership.js";
import { UserModel } from "../models/user.js";

export async function requireVendor(req: Request) {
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
    orgType: "vendor",
    status: "active",
  });

  if (!membership) {
    throw new AppError("Vendor account required", 403);
  }

  const vendor = await VendorModel.findById(membership.orgId);
  if (!vendor) {
    throw new AppError("Vendor account required", 403);
  }

  return { user, membership, vendor };
}
