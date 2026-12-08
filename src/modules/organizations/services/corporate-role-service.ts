import type { Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireCorporate } from "../../identity/lib/require-corporate.js";
import { MembershipModel } from "../../identity/models/membership.js";
import { getCorporatePermissionCatalog } from "../lib/corporate-permission-catalog.js";
import {
  hasCorporatePermission,
  isKnownCorporatePermission,
  type CorporatePermission,
} from "../lib/corporate-permissions.js";
import { isCorporateOwner } from "../lib/corporate-ownership.js";
import { CorporateRoleModel } from "../models/corporate-role.js";
import { ensureCorporateRbac } from "./corporate-rbac-bootstrap.js";

const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name"),
  description: z
    .string()
    .trim()
    .min(8, "Add a short description of what this role can do")
    .max(120),
  permissions: z.array(z.string()).min(1, "Select at least one permission"),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name").optional(),
  description: z
    .string()
    .trim()
    .min(8, "Add a short description of what this role can do")
    .max(120)
    .optional(),
  permissions: z
    .array(z.string())
    .min(1, "Select at least one permission")
    .optional(),
});

export type PublicCorporateRole = {
  id: string;
  name: string;
  slug: string;
  description: string;
  permissions: CorporatePermission[];
  isSystem: boolean;
  status: string;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
};

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

function normalizePermissions(values: string[]): CorporatePermission[] {
  const unique = [...new Set(values)];
  const invalid = unique.filter((value) => !isKnownCorporatePermission(value));
  if (invalid.length > 0) {
    throw new AppError(`Unknown permissions: ${invalid.join(", ")}`, 400);
  }
  return unique as CorporatePermission[];
}

async function requireRolesManage(req: Request) {
  const ctx = await requireCorporate(req);
  const bootstrapped = await ensureCorporateRbac(ctx);
  const corporate = bootstrapped.corporate;
  const membership = bootstrapped.membership;
  const isOwner = isCorporateOwner(corporate, ctx.user._id);

  if (!membership.roleId) {
    throw new AppError("Corporate role required", 403);
  }

  const role = await CorporateRoleModel.findById(membership.roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Corporate role required", 403);
  }

  const canManage =
    isOwner || hasCorporatePermission(role.permissions, "roles.manage");
  if (!canManage) {
    throw new AppError("You do not have permission to manage roles", 403);
  }

  return { ...ctx, corporate, membership, role };
}

async function requireRolesView(req: Request) {
  const ctx = await requireCorporate(req);
  const bootstrapped = await ensureCorporateRbac(ctx);
  const corporate = bootstrapped.corporate;
  const membership = bootstrapped.membership;
  const isOwner = isCorporateOwner(corporate, ctx.user._id);

  if (isOwner) return { ...ctx, corporate, membership };

  if (!membership.roleId) {
    throw new AppError("Corporate role required", 403);
  }

  const role = await CorporateRoleModel.findById(membership.roleId);
  if (
    !role ||
    role.status !== "active" ||
    (!hasCorporatePermission(role.permissions, "roles.view") &&
      !hasCorporatePermission(role.permissions, "roles.manage"))
  ) {
    throw new AppError("You do not have permission to view roles", 403);
  }

  return { ...ctx, corporate, membership, role };
}

async function memberCountByRoleId(roleId: Types.ObjectId | string) {
  return MembershipModel.countDocuments({
    orgType: "corporate",
    roleId,
    status: { $in: ["active", "invited"] },
  });
}

async function toPublicRole(role: {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): Promise<PublicCorporateRole> {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    description: role.description ?? "",
    permissions: role.permissions as CorporatePermission[],
    isSystem: role.isSystem,
    status: role.status,
    memberCount: await memberCountByRoleId(role.id),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

export async function listCorporateRoles(req: Request) {
  const { corporate } = await requireRolesView(req);
  const roles = await CorporateRoleModel.find({
    corporateId: corporate._id,
    status: "active",
  }).sort({ isSystem: -1, name: 1 });

  return Promise.all(roles.map((role) => toPublicRole(role)));
}

export async function createCorporateRole(req: Request, input: unknown) {
  const { corporate } = await requireRolesManage(req);
  const data = createRoleSchema.parse(input);
  const permissions = normalizePermissions(data.permissions);
  const slug = slugify(data.name);

  if (!slug) {
    throw new AppError("Enter a valid role name", 400);
  }

  const existing = await CorporateRoleModel.findOne({
    corporateId: corporate._id,
    slug,
  });
  if (existing) {
    throw new AppError("A role with this name already exists", 409);
  }

  const role = await CorporateRoleModel.create({
    corporateId: corporate._id,
    name: data.name,
    slug,
    description: data.description,
    permissions,
    isSystem: false,
    status: "active",
  });

  return toPublicRole(role);
}

export async function updateCorporateRole(
  req: Request,
  roleId: string,
  input: unknown,
) {
  const { corporate } = await requireRolesManage(req);

  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Role not found", 404);
  }

  const data = updateRoleSchema.parse(input);
  const role = await CorporateRoleModel.findOne({
    _id: roleId,
    corporateId: corporate._id,
  });

  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }

  if (data.name !== undefined) {
    const nextSlug = slugify(data.name);
    if (!nextSlug) {
      throw new AppError("Enter a valid role name", 400);
    }

    if (!role.isSystem && nextSlug !== role.slug) {
      const existing = await CorporateRoleModel.findOne({
        corporateId: corporate._id,
        slug: nextSlug,
        _id: { $ne: role._id },
      });
      if (existing) {
        throw new AppError("A role with this name already exists", 409);
      }
      role.slug = nextSlug;
    }

    role.name = data.name;
  }

  if (data.description !== undefined) {
    role.description = data.description;
  }

  if (data.permissions !== undefined) {
    role.permissions = normalizePermissions(data.permissions);
  }

  await role.save();
  return toPublicRole(role);
}

export async function deleteCorporateRole(req: Request, roleId: string) {
  const { corporate } = await requireRolesManage(req);

  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Role not found", 404);
  }

  const role = await CorporateRoleModel.findOne({
    _id: roleId,
    corporateId: corporate._id,
  });

  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }

  if (role.isSystem) {
    throw new AppError("System roles cannot be deleted", 403);
  }

  const members = await memberCountByRoleId(role.id);
  if (members > 0) {
    throw new AppError("Reassign members before deleting this role", 409);
  }

  role.status = "archived";
  await role.save();

  return { id: role.id };
}

export async function getCorporatePermissionsCatalog(req: Request) {
  await requireRolesView(req);
  return getCorporatePermissionCatalog();
}
