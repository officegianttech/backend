import type { Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { MembershipModel } from "../../identity/models/membership.js";
import { UserModel } from "../../identity/models/user.js";
import { requireCorporatePermission } from "../lib/require-corporate-permission.js";
import { createInviteToken, hashInviteToken } from "../lib/invite-token.js";
import { isCorporateOwner } from "../lib/corporate-ownership.js";
import { CorporateModel } from "../models/corporate.js";
import { CorporateRoleModel } from "../models/corporate-role.js";
import { sendCorporateInviteEmail } from "./corporate-invite-mail.js";

const inviteSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name"),
  lastName: z.string().trim().min(1, "Enter a last name"),
  email: z.email("Enter a valid email address"),
  roleId: z.string().min(1, "Select a role"),
});

const updateMemberSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name"),
  lastName: z.string().trim().min(1, "Enter a last name"),
  roleId: z.string().min(1, "Select a role"),
});

export type PublicCorporateMember = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  roleId: string;
  roleName: string;
  roleSlug: string;
  status: "active" | "invited" | "disabled";
  isOwner: boolean;
  joinedAt: string;
  lastActiveAt: string | null;
  inviteSentAt: string | null;
  inviteExpiresAt: string | null;
};

function toUiStatus(
  status: string,
): PublicCorporateMember["status"] {
  if (status === "revoked") return "disabled";
  if (status === "invited") return "invited";
  return "active";
}

async function loadRole(roleId: Types.ObjectId | string | null | undefined) {
  if (!roleId) return null;
  return CorporateRoleModel.findById(roleId).select("name slug");
}

async function toPublicMember(
  membership: {
    id: string;
    userId?: Types.ObjectId | null;
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    roleId?: Types.ObjectId | null;
    status: string;
    inviteSentAt?: Date | null;
    inviteExpiresAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  corporateOwnerUserId: Types.ObjectId | null | undefined,
  user?: {
    email: string;
    firstName: string;
    lastName: string;
  } | null,
): Promise<PublicCorporateMember> {
  const role = await loadRole(membership.roleId);
  const isOwner = Boolean(
    membership.userId &&
      corporateOwnerUserId &&
      membership.userId.equals(corporateOwnerUserId),
  );

  return {
    id: membership.id,
    firstName: user?.firstName || membership.firstName || "",
    lastName: user?.lastName || membership.lastName || "",
    email: user?.email || membership.email || "",
    roleId: membership.roleId?.toString() ?? "",
    roleName: role?.name ?? "",
    roleSlug: role?.slug ?? "",
    status: toUiStatus(membership.status),
    isOwner,
    joinedAt: membership.createdAt.toISOString(),
    lastActiveAt: null,
    inviteSentAt: membership.inviteSentAt
      ? membership.inviteSentAt.toISOString()
      : null,
    inviteExpiresAt: membership.inviteExpiresAt
      ? membership.inviteExpiresAt.toISOString()
      : null,
  };
}

async function resolveRoleForCorporate(
  corporateId: Types.ObjectId,
  roleId: string,
) {
  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Select a valid role", 400);
  }

  const role = await CorporateRoleModel.findOne({
    _id: roleId,
    corporateId,
    status: "active",
  });
  if (!role) {
    throw new AppError("Select a valid role", 400);
  }
  return role;
}

export async function listCorporateMembers(req: Request) {
  const { corporate } = await requireCorporatePermission(req, [
    "members.view",
    "members.manage",
    "members.invite",
  ]);

  const memberships = await MembershipModel.find({
    orgType: "corporate",
    orgId: corporate._id,
    status: { $in: ["active", "invited", "revoked"] },
  }).sort({ createdAt: 1 });

  const userIds = memberships
    .map((membership) => membership.userId)
    .filter((id): id is Types.ObjectId => Boolean(id));

  const users = userIds.length
    ? await UserModel.find({ _id: { $in: userIds } }).select(
        "email firstName lastName",
      )
    : [];

  const usersById = new Map(users.map((user) => [user.id, user]));

  return Promise.all(
    memberships.map((membership) =>
      toPublicMember(
        membership,
        corporate.ownerUserId,
        membership.userId
          ? (usersById.get(membership.userId.toString()) ?? null)
          : null,
      ),
    ),
  );
}

export async function getCorporateMember(req: Request, memberId: string) {
  const { corporate } = await requireCorporatePermission(req, [
    "members.view",
    "members.manage",
    "members.invite",
  ]);

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Member not found", 404);
  }

  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
  });
  if (!membership) {
    throw new AppError("Member not found", 404);
  }

  const user = membership.userId
    ? await UserModel.findById(membership.userId).select(
        "email firstName lastName",
      )
    : null;

  return toPublicMember(membership, corporate.ownerUserId, user);
}

export async function createCorporateMemberInvite(
  req: Request,
  input: unknown,
  options: { sendEmail: boolean } = { sendEmail: true },
) {
  const { corporate, user } = await requireCorporatePermission(req, [
    "members.invite",
    "members.manage",
  ]);

  const data = inviteSchema.parse(input);
  const email = data.email.trim().toLowerCase();
  const role = await resolveRoleForCorporate(corporate._id, data.roleId);

  if (email === user.email.toLowerCase()) {
    throw new AppError("You cannot invite yourself", 400);
  }

  const existingInvite = await MembershipModel.findOne({
    orgType: "corporate",
    orgId: corporate._id,
    status: "invited",
    email,
  });
  if (existingInvite) {
    throw new AppError("This email is already in your invite list", 409);
  }

  const existingUser = await UserModel.findOne({ email }).select("_id");
  if (existingUser) {
    const existingMember = await MembershipModel.findOne({
      orgType: "corporate",
      orgId: corporate._id,
      status: { $in: ["active", "revoked"] },
      userId: existingUser._id,
    });
    if (existingMember?.status === "active") {
      throw new AppError(
        "This email already belongs to a workspace member",
        409,
      );
    }
  }

  const inviteToken = createInviteToken();

  let membership;
  try {
    membership = await MembershipModel.create({
      userId: null,
      orgType: "corporate",
      orgId: corporate._id,
      roleId: role._id,
      status: "invited",
      email,
      firstName: data.firstName,
      lastName: data.lastName,
      invitedByUserId: user._id,
      inviteTokenHash: inviteToken.tokenHash,
      inviteExpiresAt: inviteToken.expiresAt,
      inviteSentAt: null,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: number }).code === 11000
    ) {
      throw new AppError("This email is already in your invite list", 409);
    }
    throw error;
  }

  if (options.sendEmail) {
    try {
      await sendCorporateInviteEmail({
        email,
        firstName: data.firstName,
        roleName: role.name,
        businessName: corporate.businessName,
        invitedByName: `${user.firstName} ${user.lastName}`.trim(),
        token: inviteToken.token,
      });
      membership.inviteSentAt = new Date();
      await membership.save();
    } catch (error) {
      // Keep the invite; caller can resend.
      const message =
        error instanceof Error ? error.message : "Failed to send invite email";
      return {
        member: await toPublicMember(membership, corporate.ownerUserId),
        emailSent: false,
        emailError: message,
      };
    }
  }

  return {
    member: await toPublicMember(membership, corporate.ownerUserId),
    emailSent: options.sendEmail,
    emailError: null as string | null,
  };
}

export async function resendCorporateMemberInvite(
  req: Request,
  memberId: string,
) {
  const { corporate, user } = await requireCorporatePermission(req, [
    "members.invite",
    "members.manage",
  ]);

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Invite not found", 404);
  }

  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
    status: "invited",
  });
  if (!membership) {
    throw new AppError("Invite not found", 404);
  }

  const role = await resolveRoleForCorporate(
    corporate._id,
    membership.roleId?.toString() ?? "",
  );

  const inviteToken = createInviteToken();
  membership.inviteTokenHash = inviteToken.tokenHash;
  membership.inviteExpiresAt = inviteToken.expiresAt;

  await sendCorporateInviteEmail({
    email: membership.email ?? "",
    firstName: membership.firstName ?? "",
    roleName: role.name,
    businessName: corporate.businessName,
    invitedByName: `${user.firstName} ${user.lastName}`.trim(),
    token: inviteToken.token,
  });

  membership.inviteSentAt = new Date();
  await membership.save();

  return toPublicMember(membership, corporate.ownerUserId);
}

export async function deleteCorporateMemberInvite(
  req: Request,
  memberId: string,
) {
  const { corporate } = await requireCorporatePermission(req, [
    "members.invite",
    "members.manage",
  ]);

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Invite not found", 404);
  }

  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
    status: "invited",
  });
  if (!membership) {
    throw new AppError("Invite not found", 404);
  }

  await membership.deleteOne();
  return { id: memberId };
}

export async function updateCorporateMember(
  req: Request,
  memberId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "members.manage",
  );

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Member not found", 404);
  }

  const data = updateMemberSchema.parse(input);
  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
  });
  if (!membership) {
    throw new AppError("Member not found", 404);
  }

  if (membership.status === "revoked") {
    throw new AppError("Reactivate this member before editing them", 400);
  }

  if (
    membership.userId &&
    isCorporateOwner(corporate, membership.userId)
  ) {
    throw new AppError("The workspace owner cannot be edited here", 400);
  }

  const nextRoleId = data.roleId;
  const roleChanging =
    membership.roleId?.toString() !== nextRoleId;

  if (roleChanging && membership.userId?.equals(user._id)) {
    throw new AppError("You cannot change your own role", 400);
  }

  const role = await resolveRoleForCorporate(corporate._id, nextRoleId);
  membership.roleId = role._id;
  membership.firstName = data.firstName;
  membership.lastName = data.lastName;

  let memberUser = membership.userId
    ? await UserModel.findById(membership.userId).select(
        "email firstName lastName",
      )
    : null;

  if (memberUser) {
    memberUser.firstName = data.firstName;
    memberUser.lastName = data.lastName;
    await memberUser.save();
  }

  await membership.save();

  return toPublicMember(membership, corporate.ownerUserId, memberUser);
}

export async function disableCorporateMember(req: Request, memberId: string) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "members.manage",
  );

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Member not found", 404);
  }

  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
    status: "active",
  });
  if (!membership) {
    throw new AppError("Member not found", 404);
  }

  if (
    membership.userId &&
    isCorporateOwner(corporate, membership.userId)
  ) {
    throw new AppError("The workspace owner cannot be disabled", 400);
  }

  if (membership.userId?.equals(user._id)) {
    throw new AppError("You cannot disable your own access", 400);
  }

  membership.status = "revoked";
  await membership.save();

  const memberUser = membership.userId
    ? await UserModel.findById(membership.userId).select(
        "email firstName lastName",
      )
    : null;

  return toPublicMember(membership, corporate.ownerUserId, memberUser);
}

export async function reactivateCorporateMember(
  req: Request,
  memberId: string,
) {
  const { corporate } = await requireCorporatePermission(req, "members.manage");

  if (!Types.ObjectId.isValid(memberId)) {
    throw new AppError("Member not found", 404);
  }

  const membership = await MembershipModel.findOne({
    _id: memberId,
    orgType: "corporate",
    orgId: corporate._id,
    status: "revoked",
  });
  if (!membership) {
    throw new AppError("Member not found", 404);
  }

  membership.status = "active";
  await membership.save();

  const memberUser = membership.userId
    ? await UserModel.findById(membership.userId).select(
        "email firstName lastName",
      )
    : null;

  return toPublicMember(membership, corporate.ownerUserId, memberUser);
}

/** Used by onboarding complete to deliver queued invites. */
export async function deliverPendingCorporateInvites(input: {
  corporateId: Types.ObjectId;
  businessName: string;
  invitedByName: string;
}) {
  const pending = await MembershipModel.find({
    orgType: "corporate",
    orgId: input.corporateId,
    status: "invited",
    inviteSentAt: null,
  });

  let sent = 0;
  for (const invite of pending) {
    const role = invite.roleId
      ? await CorporateRoleModel.findById(invite.roleId).select("name")
      : null;
    const token = createInviteToken();
    invite.inviteTokenHash = token.tokenHash;
    invite.inviteExpiresAt = token.expiresAt;

    try {
      await sendCorporateInviteEmail({
        email: invite.email ?? "",
        firstName: invite.firstName ?? "",
        roleName: role?.name ?? "Member",
        businessName: input.businessName,
        invitedByName: input.invitedByName,
        token: token.token,
      });
      invite.inviteSentAt = new Date();
      await invite.save();
      sent += 1;
    } catch {
      // Leave invite unsent so it can be resent from Team later.
      await invite.save();
    }
  }

  return { invitesSent: sent, pending: pending.length };
}

export async function getCorporateInvitePreview(token: string) {
  if (!token.trim()) {
    throw new AppError("Invite token is required", 400);
  }

  const membership = await MembershipModel.findOne({
    orgType: "corporate",
    status: "invited",
    inviteTokenHash: hashInviteToken(token.trim()),
  });

  if (
    !membership ||
    !membership.inviteExpiresAt ||
    membership.inviteExpiresAt.getTime() <= Date.now()
  ) {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  const [role, corporate] = await Promise.all([
    membership.roleId
      ? CorporateRoleModel.findById(membership.roleId).select("name")
      : null,
    CorporateModel.findById(membership.orgId).select("businessName status"),
  ]);

  if (!corporate || corporate.status !== "active") {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  return {
    email: membership.email ?? "",
    firstName: membership.firstName ?? "",
    lastName: membership.lastName ?? "",
    roleName: role?.name ?? "",
    businessName: corporate.businessName,
    expiresAt: membership.inviteExpiresAt.toISOString(),
  };
}
