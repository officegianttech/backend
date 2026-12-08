import { Types } from "mongoose";
import { z } from "zod";
import { env } from "../../../shared/config/env.js";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";
import {
  createSessionToken,
  hashToken,
} from "../lib/cookie-token.js";
import { RoleModel } from "../models/role.js";
import { StaffInviteModel } from "../models/staff-invite.js";
import {
  STAFF_STATUSES,
  StaffModel,
  type StaffStatus,
} from "../models/staff.js";

export const STAFF_SORTS = [
  "name-asc",
  "name-desc",
  "date-added-newest",
  "date-added-oldest",
  "last-active",
] as const;

export type StaffSort = (typeof STAFF_SORTS)[number];

export type ListStaffMembersInput = PaginationInput & {
  status?: StaffStatus;
  roleId?: string;
  sort?: StaffSort;
};

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_TTL_DAYS = 7;

const inviteStaffSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name"),
  lastName: z.string().trim().min(1, "Enter a last name"),
  email: z.email("Enter a valid work email"),
  roleId: z.string().min(1, "Select a role"),
});

const updateStaffRoleSchema = z.object({
  roleId: z.string().min(1, "Select a role"),
});

const updateStaffStatusSchema = z.object({
  status: z.enum(["active", "disabled"]),
});

export type PublicAdminStaff = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: StaffStatus;
  roleId: string;
  roleName: string;
  roleSlug: string;
  joinedAt: string;
  lastActiveAt: string | null;
};

type RoleSummary = {
  id: string;
  name: string;
  slug: string;
};

function idParam(value: string) {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppError("Member not found", 404);
  }
  return value;
}

async function getAssignableRole(roleId: string): Promise<RoleSummary> {
  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Select a valid role", 400);
  }

  const role = await RoleModel.findById(roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }
  if (role.slug === "superadmin") {
    throw new AppError("Cannot assign the superadmin role", 403);
  }

  return { id: role.id, name: role.name, slug: role.slug };
}

async function roleMap() {
  const roles = await RoleModel.find({ status: "active" }).select(
    "_id name slug",
  );
  return new Map(
    roles.map((role) => [
      role.id,
      { id: role.id, name: role.name, slug: role.slug },
    ]),
  );
}

function toPublicStaff(
  member: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    status: StaffStatus;
    roleId: Types.ObjectId | string;
    createdAt: Date;
    lastLoginAt?: Date | null;
  },
  role: RoleSummary | undefined,
): PublicAdminStaff {
  return {
    id: member.id,
    email: member.email,
    firstName: member.firstName,
    lastName: member.lastName,
    status: member.status,
    roleId: role?.id ?? String(member.roleId),
    roleName: role?.name ?? "Unknown",
    roleSlug: role?.slug ?? "",
    joinedAt: member.createdAt.toISOString(),
    lastActiveAt: member.lastLoginAt
      ? member.lastLoginAt.toISOString()
      : null,
  };
}

async function revokeOpenInvites(staffId: string) {
  await StaffInviteModel.updateMany(
    {
      staffId,
      consumedAt: null,
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
  );
}

async function createInviteToken(staffId: string, invitedByStaffId: string) {
  await revokeOpenInvites(staffId);

  const token = createSessionToken();
  await StaffInviteModel.create({
    staffId,
    tokenHash: hashToken(token),
    invitedByStaffId,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  });

  return token;
}

async function sendStaffInviteEmail(input: {
  email: string;
  firstName: string;
  roleName: string;
  invitedByName: string;
  token: string;
}) {
  const acceptUrl = `${env.BACK_OFFICE_APP_URL.replace(/\/$/, "")}/accept-invite?token=${encodeURIComponent(input.token)}`;

  await sendTemplateEmail({
    to: input.email,
    subject: "You're invited to Office Giant",
    template: "staff-invite",
    data: {
      firstName: input.firstName,
      roleName: input.roleName,
      invitedByName: input.invitedByName,
      acceptUrl,
      expiresInDays: INVITE_TTL_DAYS,
    },
  });
}

function staffSort(sort: StaffSort = "name-asc"): Record<string, 1 | -1> {
  switch (sort) {
    case "name-desc":
      return { firstName: -1, lastName: -1 };
    case "date-added-newest":
      return { createdAt: -1 };
    case "date-added-oldest":
      return { createdAt: 1 };
    case "last-active":
      return { lastLoginAt: -1, createdAt: -1 };
    case "name-asc":
    default:
      return { firstName: 1, lastName: 1 };
  }
}

export function parseStaffListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const roleId =
    typeof query.roleId === "string" && Types.ObjectId.isValid(query.roleId)
      ? query.roleId
      : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;

  const status =
    statusValue &&
    (STAFF_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as StaffStatus)
      : undefined;
  const sort =
    sortValue && (STAFF_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as StaffSort)
      : undefined;

  return { status, roleId, sort };
}

export async function listStaffMembers(
  input: ListStaffMembersInput,
): Promise<PaginatedResult<PublicAdminStaff>> {
  const filter: Record<string, unknown> = {};
  if (input.status) filter.status = input.status;
  if (input.roleId) filter.roleId = input.roleId;

  const [total, staff, roles] = await Promise.all([
    StaffModel.countDocuments(filter),
    StaffModel.find(filter)
      .sort(staffSort(input.sort))
      .skip(input.skip)
      .limit(input.limit),
    roleMap(),
  ]);

  return paginatedResult(
    staff.map((member) =>
      toPublicStaff(member, roles.get(String(member.roleId))),
    ),
    total,
    input.page,
    input.limit,
  );
}

export async function inviteStaffMember(
  input: unknown,
  actor: { id: string; firstName: string; lastName: string },
) {
  const data = inviteStaffSchema.parse(input);
  const email = data.email.trim().toLowerCase();
  const role = await getAssignableRole(data.roleId);
  const invitedByName = `${actor.firstName} ${actor.lastName}`.trim();

  const existing = await StaffModel.findOne({ email });

  if (existing?.status === "active") {
    throw new AppError("A member with this email already exists", 409);
  }

  if (existing?.status === "disabled") {
    throw new AppError(
      "This member is disabled. Reactivate them instead of inviting again.",
      409,
    );
  }

  let staff = existing;
  if (staff) {
    staff.firstName = data.firstName;
    staff.lastName = data.lastName;
    staff.roleId = new Types.ObjectId(role.id);
    staff.status = "invited";
    staff.passwordHash = null;
    await staff.save();
  } else {
    staff = await StaffModel.create({
      email,
      firstName: data.firstName,
      lastName: data.lastName,
      roleId: role.id,
      status: "invited",
      passwordHash: null,
    });
  }

  const token = await createInviteToken(staff.id, actor.id);
  let emailSent = true;
  let emailError: string | undefined;

  try {
    await sendStaffInviteEmail({
      email: staff.email,
      firstName: staff.firstName,
      roleName: role.name,
      invitedByName,
      token,
    });
  } catch (error) {
    emailSent = false;
    emailError =
      error instanceof Error ? error.message : "Failed to send invite email";
  }

  const roles = await roleMap();
  return {
    member: toPublicStaff(staff, roles.get(String(staff.roleId))),
    emailSent,
    emailError,
  };
}

export async function resendStaffInvite(
  staffId: string,
  actor: { id: string; firstName: string; lastName: string },
) {
  const id = idParam(staffId);
  const staff = await StaffModel.findById(id);
  if (!staff) throw new AppError("Member not found", 404);
  if (staff.status !== "invited") {
    throw new AppError("Only invited members can be resent an invite", 400);
  }

  const role = await getAssignableRole(String(staff.roleId));
  const token = await createInviteToken(staff.id, actor.id);
  const invitedByName = `${actor.firstName} ${actor.lastName}`.trim();

  await sendStaffInviteEmail({
    email: staff.email,
    firstName: staff.firstName,
    roleName: role.name,
    invitedByName,
    token,
  });

  const roles = await roleMap();
  return toPublicStaff(staff, roles.get(String(staff.roleId)));
}

export async function cancelStaffInvite(staffId: string) {
  const id = idParam(staffId);
  const staff = await StaffModel.findById(id);
  if (!staff) throw new AppError("Member not found", 404);
  if (staff.status !== "invited") {
    throw new AppError("Only invited members can have invites cancelled", 400);
  }

  await revokeOpenInvites(staff.id);
  await StaffInviteModel.deleteMany({ staffId: staff.id });
  await staff.deleteOne();

  return { id: staff.id };
}

export async function updateStaffRole(staffId: string, input: unknown) {
  const id = idParam(staffId);
  const data = updateStaffRoleSchema.parse(input);
  const staff = await StaffModel.findById(id);
  if (!staff) throw new AppError("Member not found", 404);

  const currentRole = await RoleModel.findById(staff.roleId);
  if (currentRole?.slug === "superadmin") {
    throw new AppError("The superadmin member role cannot be changed", 403);
  }

  const role = await getAssignableRole(data.roleId);
  staff.roleId = new Types.ObjectId(role.id);
  await staff.save();

  return toPublicStaff(staff, role);
}

export async function updateStaffStatus(staffId: string, input: unknown) {
  const id = idParam(staffId);
  const data = updateStaffStatusSchema.parse(input);
  const staff = await StaffModel.findById(id);
  if (!staff) throw new AppError("Member not found", 404);

  const currentRole = await RoleModel.findById(staff.roleId);
  if (currentRole?.slug === "superadmin" && data.status === "disabled") {
    throw new AppError("The superadmin account cannot be disabled", 403);
  }

  if (staff.status === "invited") {
    throw new AppError("Cancel the invite instead of changing status", 400);
  }

  if (data.status === "active" && staff.status === "disabled") {
    const withPassword = await StaffModel.findById(staff.id).select(
      "+passwordHash",
    );
    if (!withPassword?.passwordHash) {
      throw new AppError(
        "This member has no password. Send a new invite instead.",
        400,
      );
    }
    staff.status = "active";
  } else if (data.status === "disabled" && staff.status === "active") {
    staff.status = "disabled";
  } else {
    throw new AppError("Member is already in that status", 400);
  }

  await staff.save();
  const roles = await roleMap();
  return toPublicStaff(staff, roles.get(String(staff.roleId)));
}
