import bcrypt from "bcryptjs";
import type { Request } from "express";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { hashToken } from "../lib/cookie-token.js";
import { requireStaff } from "../lib/require-staff.js";
import {
  resolveStaffAccess,
  toPublicRole,
  type PublicRole,
} from "../lib/staff-access.js";
import { StaffInviteModel } from "../models/staff-invite.js";
import { StaffModel } from "../models/staff.js";

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const acceptInviteSchema = z.object({
  token: z.string().trim().min(1, "Invite token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type PublicStaff = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  role: PublicRole;
};

export type StaffAuthResult = {
  staff: PublicStaff;
};

function toPublicStaff(
  staff: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    status: string;
  },
  role: PublicRole,
): PublicStaff {
  return {
    id: staff.id,
    email: staff.email,
    firstName: staff.firstName,
    lastName: staff.lastName,
    status: staff.status,
    role,
  };
}

export async function loginStaff(input: unknown): Promise<StaffAuthResult> {
  const data = loginSchema.parse(input);
  const staff = await StaffModel.findOne({ email: data.email }).select(
    "+passwordHash",
  );

  if (!staff?.passwordHash) {
    throw new AppError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(data.password, staff.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password", 401);
  }

  if (staff.status !== "active") {
    throw new AppError("Staff account is not active", 403);
  }

  const access = await resolveStaffAccess(staff);

  staff.lastLoginAt = new Date();
  await staff.save();

  return {
    staff: toPublicStaff(staff, toPublicRole(access.role)),
  };
}

export async function getCurrentStaffSession(
  req: Request,
): Promise<StaffAuthResult> {
  const access = await requireStaff(req);
  return {
    staff: toPublicStaff(access.staff, toPublicRole(access.role)),
  };
}

export async function acceptStaffInvite(
  input: unknown,
): Promise<StaffAuthResult> {
  const data = acceptInviteSchema.parse(input);
  const invite = await StaffInviteModel.findOne({
    tokenHash: hashToken(data.token),
  });

  if (!invite || invite.revokedAt || invite.consumedAt) {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  if (invite.expiresAt.getTime() <= Date.now()) {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  const staff = await StaffModel.findById(invite.staffId).select("+passwordHash");
  if (!staff || staff.status !== "invited") {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  staff.passwordHash = await bcrypt.hash(data.password, 12);
  staff.status = "active";
  staff.emailVerifiedAt = new Date();
  staff.lastLoginAt = new Date();
  await staff.save();

  invite.consumedAt = new Date();
  await invite.save();

  await StaffInviteModel.updateMany(
    {
      staffId: staff.id,
      _id: { $ne: invite.id },
      consumedAt: null,
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
  );

  const access = await resolveStaffAccess(staff);
  return {
    staff: toPublicStaff(staff, toPublicRole(access.role)),
  };
}
