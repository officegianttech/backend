import type { Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { MembershipModel } from "../../identity/models/membership.js";
import { requireCorporateOwner } from "../lib/require-corporate-owner.js";
import { BranchModel } from "../models/branch.js";
import { CorporateRoleModel } from "../models/corporate-role.js";
import { toPublicBranch } from "./corporate-branches-service.js";
import {
  createCorporateMemberInvite,
  deleteCorporateMemberInvite,
  deliverPendingCorporateInvites,
} from "./corporate-members-service.js";

const optionalString = z.string().trim().optional().default("");

const companyProfileSchema = z.object({
  businessName: z.string().trim().min(2, "Enter a business name"),
  cacNumber: z
    .string()
    .trim()
    .min(2, "Enter your CAC / RC number")
    .transform((value) => value.replace(/\s+/g, "").toUpperCase()),
  taxId: optionalString,
  phone: z.string().trim().min(7, "Enter a phone number"),
  email: z.email("Enter a valid email address"),
  addressLine1: z.string().trim().min(2, "Enter an address"),
  city: z.string().trim().min(2, "Enter a city"),
  state: z.string().trim().min(2, "Enter a state"),
  placeId: z.string().trim().optional().nullable(),
  lat: z.number().finite().optional().nullable(),
  lng: z.number().finite().optional().nullable(),
});

function toPublicCorporateProfile(corporate: {
  id: string;
  businessName: string;
  cacNumber: string;
  taxId?: string | null;
  phone?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  placeId?: string | null;
  lat?: number | null;
  lng?: number | null;
  ownerUserId?: Types.ObjectId | null;
  onboardingCompletedAt?: Date | null;
  status: string;
}) {
  return {
    id: corporate.id,
    businessName: corporate.businessName,
    cacNumber: corporate.cacNumber,
    taxId: corporate.taxId ?? "",
    phone: corporate.phone ?? "",
    email: corporate.email ?? "",
    addressLine1: corporate.addressLine1 ?? "",
    city: corporate.city ?? "",
    state: corporate.state ?? "",
    placeId: corporate.placeId ?? null,
    lat: corporate.lat ?? null,
    lng: corporate.lng ?? null,
    ownerUserId: corporate.ownerUserId?.toString() ?? "",
    onboardingCompletedAt: corporate.onboardingCompletedAt
      ? corporate.onboardingCompletedAt.toISOString()
      : null,
    status: corporate.status,
  };
}

async function toPublicInvite(membership: {
  id: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  roleId?: Types.ObjectId | null;
  status: string;
  inviteSentAt?: Date | null;
  inviteExpiresAt?: Date | null;
  createdAt: Date;
}) {
  const role = membership.roleId
    ? await CorporateRoleModel.findById(membership.roleId).select("name slug")
    : null;

  return {
    id: membership.id,
    email: membership.email ?? "",
    firstName: membership.firstName ?? "",
    lastName: membership.lastName ?? "",
    roleId: membership.roleId?.toString() ?? "",
    roleName: role?.name ?? "",
    roleSlug: role?.slug ?? "",
    status: membership.status,
    inviteSentAt: membership.inviteSentAt
      ? membership.inviteSentAt.toISOString()
      : null,
    inviteExpiresAt: membership.inviteExpiresAt
      ? membership.inviteExpiresAt.toISOString()
      : null,
    createdAt: membership.createdAt.toISOString(),
  };
}

function assertOnboardingOpen(corporate: {
  onboardingCompletedAt?: Date | null;
}) {
  if (corporate.onboardingCompletedAt) {
    throw new AppError("Onboarding is already complete", 409);
  }
}

export async function getCorporateProfile(req: Request) {
  const { corporate, user } = await requireCorporateOwner(req);
  return {
    ...toPublicCorporateProfile(corporate),
    isOwner: true,
    ownerUserId: corporate.ownerUserId?.toString() ?? user._id.toString(),
  };
}

export async function updateCorporateProfile(req: Request, input: unknown) {
  const { corporate } = await requireCorporateOwner(req);
  assertOnboardingOpen(corporate);

  const data = companyProfileSchema.parse(input);

  corporate.businessName = data.businessName;
  corporate.cacNumber = data.cacNumber;
  corporate.taxId = data.taxId;
  corporate.phone = data.phone;
  corporate.email = data.email.toLowerCase();
  corporate.addressLine1 = data.addressLine1;
  corporate.city = data.city;
  corporate.state = data.state;
  corporate.placeId = data.placeId || null;
  corporate.lat = data.lat ?? null;
  corporate.lng = data.lng ?? null;

  try {
    await corporate.save();
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: number }).code === 11000
    ) {
      throw new AppError("CAC / RC number already registered", 409);
    }
    throw error;
  }

  return toPublicCorporateProfile(corporate);
}

export async function listCorporateInvites(req: Request) {
  const { corporate } = await requireCorporateOwner(req);
  const invites = await MembershipModel.find({
    orgType: "corporate",
    orgId: corporate._id,
    status: "invited",
  }).sort({ createdAt: 1 });

  return Promise.all(invites.map((invite) => toPublicInvite(invite)));
}

export async function createCorporateInvite(req: Request, input: unknown) {
  const { corporate } = await requireCorporateOwner(req);
  assertOnboardingOpen(corporate);

  const result = await createCorporateMemberInvite(req, input, {
    sendEmail: false,
  });

  return {
    id: result.member.id,
    email: result.member.email,
    firstName: result.member.firstName,
    lastName: result.member.lastName,
    roleId: result.member.roleId,
    roleName: result.member.roleName,
    roleSlug: result.member.roleSlug,
    status: "invited",
    inviteSentAt: result.member.inviteSentAt,
    inviteExpiresAt: result.member.inviteExpiresAt,
    createdAt: result.member.joinedAt,
  };
}

export async function deleteCorporateInvite(req: Request, inviteId: string) {
  const { corporate } = await requireCorporateOwner(req);
  assertOnboardingOpen(corporate);
  return deleteCorporateMemberInvite(req, inviteId);
}

export async function completeCorporateOnboarding(req: Request) {
  const { corporate, user } = await requireCorporateOwner(req);

  if (corporate.onboardingCompletedAt) {
    return {
      corporate: toPublicCorporateProfile(corporate),
      alreadyCompleted: true,
    };
  }

  const hasCompanyBasics =
    Boolean(corporate.phone?.trim()) &&
    Boolean(corporate.email?.trim()) &&
    Boolean(corporate.addressLine1?.trim()) &&
    Boolean(corporate.city?.trim()) &&
    Boolean(corporate.state?.trim());

  if (!hasCompanyBasics) {
    throw new AppError("Complete company details before finishing setup", 400);
  }

  const primaryBranch = await BranchModel.findOne({
    corporateId: corporate._id,
    isPrimary: true,
    status: "active",
  });

  if (!primaryBranch) {
    throw new AppError("Add a primary branch before finishing setup", 400);
  }

  const delivery = await deliverPendingCorporateInvites({
    corporateId: corporate._id,
    businessName: corporate.businessName,
    invitedByName: `${user.firstName} ${user.lastName}`.trim(),
  });

  corporate.onboardingCompletedAt = new Date();
  await corporate.save();

  return {
    corporate: toPublicCorporateProfile(corporate),
    invitesSent: delivery.invitesSent,
    alreadyCompleted: false,
  };
}

export async function getCorporateOnboardingState(req: Request) {
  const { corporate } = await requireCorporateOwner(req);

  const [branches, invites] = await Promise.all([
    BranchModel.find({
      corporateId: corporate._id,
      status: "active",
    }).sort({ isPrimary: -1, createdAt: 1 }),
    MembershipModel.find({
      orgType: "corporate",
      orgId: corporate._id,
      status: "invited",
    }).sort({ createdAt: 1 }),
  ]);

  const primaryBranch =
    branches.find((branch) => branch.isPrimary) ?? branches[0] ?? null;

  return {
    corporate: toPublicCorporateProfile(corporate),
    branch: primaryBranch ? toPublicBranch(primaryBranch) : null,
    invites: await Promise.all(invites.map((invite) => toPublicInvite(invite))),
  };
}
