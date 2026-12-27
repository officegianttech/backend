import bcrypt from "bcryptjs";
import type { Request } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { CorporateModel } from "../../organizations/models/corporate.js";
import { CorporateRoleModel } from "../../organizations/models/corporate-role.js";
import { hashInviteToken } from "../../organizations/lib/invite-token.js";
import {
  getCorporateInvitePreview,
} from "../../organizations/services/corporate-members-service.js";
import {
  getCorporateSystemRole,
  seedCorporateRoles,
} from "../../organizations/services/corporate-role-seed.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireCorporate } from "../lib/require-corporate.js";
import {
  findActiveSession,
  readSessionToken,
} from "../lib/session-cookie.js";
import { MembershipModel } from "../models/membership.js";
import { UserModel } from "../models/user.js";
import { issueAndSendIndividualWelcome } from "./email-verification-service.js";

const registerVendorSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name"),
  lastName: z.string().trim().min(1, "Enter your last name"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  tradingName: z.string().trim().min(2, "Enter your company name"),
});

function nationalPhoneDigits(value: string): string {
  return value.replace(/\D/g, "").replace(/^0+/, "");
}

function toStoredPhone(countryCode: string, national: string): string {
  const code = countryCode.trim();
  const prefix = code.startsWith("+") ? code : `+${code}`;
  return `${prefix}${nationalPhoneDigits(national)}`;
}

const registerIndividualSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name"),
  lastName: z.string().trim().min(1, "Enter your last name"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phoneCountryCode: z
    .string()
    .trim()
    .regex(/^\+\d{1,4}$/, "Enter a valid country code")
    .optional(),
  phone: z.string().trim().optional(),
}).superRefine((data, context) => {
  const digits = nationalPhoneDigits(data.phone ?? "");
  if (digits.length === 0) return;
  if (!data.phoneCountryCode) {
    context.addIssue({
      code: "custom",
      path: ["phoneCountryCode"],
      message: "Enter a valid country code",
    });
  }
  if (digits.length < 7) {
    context.addIssue({
      code: "custom",
      path: ["phone"],
      message: "Enter a valid phone number",
    });
  }
});

const registerCorporateSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name"),
  cacNumber: z
    .string()
    .trim()
    .min(2, "Enter your CAC / RC number")
    .transform((value) => value.replace(/\s+/g, "").toUpperCase()),
  firstName: z.string().trim().min(1, "Enter your first name"),
  lastName: z.string().trim().min(1, "Enter your last name"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const acceptCorporateInviteSchema = z.object({
  token: z.string().trim().min(1, "Invite token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().trim().min(1, "Enter your first name").optional(),
  lastName: z.string().trim().min(1, "Enter your last name").optional(),
});

export { getCorporateInvitePreview };

type PublicUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: string;
  emailVerified: boolean;
};

type PublicMembership = {
  id: string;
  orgType: string;
  orgId: string;
  role: string | null;
  roleId: string | null;
  roleName: string | null;
  roleSlug: string | null;
  permissions: string[];
  status: string;
  welcomeDismissedAt: string | null;
};

type CurrentVendor = {
  id: string;
  tradingName: string;
  status: string;
};

type CurrentCorporate = {
  id: string;
  businessName: string;
  cacNumber: string;
  status: string;
  ownerUserId: string;
  isOwner: boolean;
  onboardingCompletedAt: string | null;
};

type AuthResult = {
  user: PublicUser;
  memberships: PublicMembership[];
};

export type CurrentSession = AuthResult & {
  vendor: CurrentVendor | null;
  corporate: CurrentCorporate | null;
};

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: number }).code === 11000
  );
}

function duplicateKeyField(error: unknown): string | undefined {
  if (!isDuplicateKey(error)) return undefined;
  const keyPattern = (error as { keyPattern?: Record<string, number> })
    .keyPattern;
  if (!keyPattern) return undefined;
  return Object.keys(keyPattern)[0];
}

function toPublicUser(user: {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  status: string;
  emailVerifiedAt?: Date | null;
  emailVerifySentAt?: Date | null;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone?.trim() || "",
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt) || !user.emailVerifySentAt,
  };
}

function toPublicMembership(
  membership: {
    id: string;
    orgType: string;
    orgId: { toString(): string } | string;
    role?: string | null;
    roleId?: { toString(): string } | string | null;
    status: string;
    welcomeDismissedAt?: Date | null;
  },
  corporateRole?: {
    id: string;
    name: string;
    slug: string;
    permissions: string[];
  } | null,
): PublicMembership {
  return {
    id: membership.id,
    orgType: membership.orgType,
    orgId: membership.orgId.toString(),
    role: membership.role ?? null,
    roleId: corporateRole?.id ?? (membership.roleId?.toString() || null),
    roleName: corporateRole?.name ?? null,
    roleSlug: corporateRole?.slug ?? null,
    permissions: corporateRole?.permissions ?? [],
    status: membership.status,
    welcomeDismissedAt: membership.welcomeDismissedAt
      ? membership.welcomeDismissedAt.toISOString()
      : null,
  };
}

async function membershipsFor(userId: mongoose.Types.ObjectId) {
  const memberships = await MembershipModel.find({
    userId,
    status: "active",
  });

  const roleIds = memberships
    .map((membership) => membership.roleId)
    .filter((roleId): roleId is mongoose.Types.ObjectId => Boolean(roleId));

  const roles =
    roleIds.length > 0
      ? await CorporateRoleModel.find({ _id: { $in: roleIds } })
      : [];

  const rolesById = new Map(roles.map((role) => [role.id, role]));

  return memberships.map((membership) =>
    toPublicMembership(
      membership,
      membership.roleId
        ? (rolesById.get(membership.roleId.toString()) ?? null)
        : null,
    ),
  );
}

export async function getCurrentSession(req: Request): Promise<CurrentSession> {
  const session = await findActiveSession(readSessionToken(req));
  if (!session) {
    throw new AppError("Not authenticated", 401);
  }

  const user = await UserModel.findById(session.userId);
  if (!user || user.status !== "active") {
    throw new AppError("Not authenticated", 401);
  }

  const memberships = await membershipsFor(user._id);
  const vendorMembership = memberships.find(
    (membership) => membership.orgType === "vendor",
  );
  const corporateMembership = memberships.find(
    (membership) => membership.orgType === "corporate",
  );

  const [vendorRecord, corporateRecord] = await Promise.all([
    vendorMembership
      ? VendorModel.findById(vendorMembership.orgId)
      : Promise.resolve(null),
    corporateMembership
      ? CorporateModel.findById(corporateMembership.orgId)
      : Promise.resolve(null),
  ]);

  return {
    user: toPublicUser(user),
    memberships,
    vendor: vendorRecord
      ? {
          id: vendorRecord.id,
          tradingName: vendorRecord.tradingName,
          status: vendorRecord.status,
        }
      : null,
    corporate: corporateRecord
      ? {
          id: corporateRecord.id,
          businessName: corporateRecord.businessName,
          cacNumber: corporateRecord.cacNumber,
          status: corporateRecord.status,
          ownerUserId: corporateRecord.ownerUserId
            ? corporateRecord.ownerUserId.toString()
            : "",
          isOwner: Boolean(
            corporateRecord.ownerUserId &&
              corporateRecord.ownerUserId.equals(user._id),
          ),
          onboardingCompletedAt: corporateRecord.onboardingCompletedAt
            ? corporateRecord.onboardingCompletedAt.toISOString()
            : null,
        }
      : null,
  };
}

export async function registerVendor(input: unknown): Promise<AuthResult> {
  const data = registerVendorSchema.parse(input);
  const passwordHash = await bcrypt.hash(data.password, 12);
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const user = new UserModel({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
    });
    await user.save({ session });

    const vendor = new VendorModel({
      tradingName: data.tradingName,
    });
    await vendor.save({ session });

    const membership = new MembershipModel({
      userId: user._id,
      orgType: "vendor",
      orgId: vendor._id,
      role: "owner",
    });
    await membership.save({ session });

    await session.commitTransaction();

    return {
      user: toPublicUser(user),
      memberships: [toPublicMembership(membership)],
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    if (isDuplicateKey(error)) {
      throw new AppError("Email already registered", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function registerIndividual(input: unknown): Promise<AuthResult> {
  const data = registerIndividualSchema.parse(input);
  const passwordHash = await bcrypt.hash(data.password, 12);

  try {
    const phoneDigits = nationalPhoneDigits(data.phone ?? "");
    const user = await UserModel.create({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      ...(phoneDigits && data.phoneCountryCode
        ? { phone: toStoredPhone(data.phoneCountryCode, data.phone ?? "") }
        : {}),
    });

    try {
      await issueAndSendIndividualWelcome(user);
    } catch (error) {
      console.error("Welcome email failed", error);
    }

    return {
      user: toPublicUser(user),
      memberships: [],
    };
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError("Email already registered", 409);
    }
    throw error;
  }
}

export async function registerCorporate(input: unknown): Promise<AuthResult> {
  const data = registerCorporateSchema.parse(input);
  const passwordHash = await bcrypt.hash(data.password, 12);
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const user = new UserModel({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
    });
    await user.save({ session });

    const corporate = new CorporateModel({
      businessName: data.businessName,
      cacNumber: data.cacNumber,
      ownerUserId: user._id,
    });
    await corporate.save({ session });

    await seedCorporateRoles(corporate._id, session);
    const administratorRole = await getCorporateSystemRole(
      corporate._id,
      "administrator",
      session,
    );

    const membership = new MembershipModel({
      userId: user._id,
      orgType: "corporate",
      orgId: corporate._id,
      roleId: administratorRole._id,
    });
    await membership.save({ session });

    await session.commitTransaction();

    return {
      user: toPublicUser(user),
      memberships: [toPublicMembership(membership, administratorRole)],
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    const field = duplicateKeyField(error);
    if (field === "cacNumber") {
      throw new AppError("CAC / RC number already registered", 409);
    }
    if (isDuplicateKey(error)) {
      throw new AppError("Email already registered", 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function login(input: unknown): Promise<AuthResult> {
  const data = loginSchema.parse(input);
  const user = await UserModel.findOne({ email: data.email }).select(
    "+passwordHash",
  );

  if (!user) {
    throw new AppError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password", 401);
  }

  if (user.status !== "active") {
    throw new AppError("Account is disabled", 403);
  }

  return {
    user: toPublicUser(user),
    memberships: await membershipsFor(user._id),
  };
}

export async function acceptCorporateInvite(
  input: unknown,
): Promise<AuthResult> {
  const data = acceptCorporateInviteSchema.parse(input);
  const membership = await MembershipModel.findOne({
    orgType: "corporate",
    status: "invited",
    inviteTokenHash: hashInviteToken(data.token),
  });

  if (
    !membership ||
    !membership.inviteExpiresAt ||
    membership.inviteExpiresAt.getTime() <= Date.now()
  ) {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  const corporate = await CorporateModel.findById(membership.orgId);
  if (!corporate || corporate.status !== "active") {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  const email = (membership.email ?? "").toLowerCase();
  if (!email) {
    throw new AppError("This invite link is invalid or has expired", 400);
  }

  const firstName =
    data.firstName?.trim() || membership.firstName?.trim() || "";
  const lastName = data.lastName?.trim() || membership.lastName?.trim() || "";
  if (!firstName || !lastName) {
    throw new AppError("Enter your first and last name", 400);
  }

  let user = await UserModel.findOne({ email }).select("+passwordHash");

  if (user) {
    if (user.status !== "active") {
      throw new AppError("Account is disabled", 403);
    }
    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        "An account with this email already exists. Enter your password to join.",
        401,
      );
    }
  } else {
    user = await UserModel.create({
      email,
      passwordHash: await bcrypt.hash(data.password, 12),
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    });
  }

  const existingActive = await MembershipModel.findOne({
    userId: user._id,
    orgType: "corporate",
    orgId: corporate._id,
    status: "active",
  });
  if (existingActive) {
    throw new AppError("You already belong to this workspace", 409);
  }

  membership.userId = user._id;
  membership.firstName = firstName;
  membership.lastName = lastName;
  membership.status = "active";
  membership.inviteAcceptedAt = new Date();
  membership.inviteTokenHash = null;
  membership.inviteExpiresAt = null;
  await membership.save();

  if (!user.firstName || !user.lastName) {
    user.firstName = firstName;
    user.lastName = lastName;
    await user.save();
  }

  return {
    user: toPublicUser(user),
    memberships: await membershipsFor(user._id),
  };
}

export async function dismissCorporateWelcome(
  req: Request,
): Promise<CurrentSession> {
  const { membership } = await requireCorporate(req);

  if (!membership.welcomeDismissedAt) {
    membership.welcomeDismissedAt = new Date();
    await membership.save();
  }

  return getCurrentSession(req);
}
