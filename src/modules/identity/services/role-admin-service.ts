import { Types } from "mongoose";
import { z } from "zod";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { getPermissionCatalog } from "../lib/permission-catalog.js";
import {
  isKnownPermission,
  SUPERADMIN_PERMISSION,
  type Permission,
  type RolePermission,
} from "../lib/permissions.js";
import { RoleModel } from "../models/role.js";
import { StaffModel } from "../models/staff.js";

const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name"),
  description: z.string().trim().max(50).optional().default(""),
  permissions: z.array(z.string()).min(1, "Select at least one permission"),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name").optional(),
  description: z.string().trim().max(50).optional(),
  permissions: z
    .array(z.string())
    .min(1, "Select at least one permission")
    .optional(),
});

export type PublicAdminRole = {
  id: string;
  name: string;
  slug: string;
  description: string;
  permissions: RolePermission[];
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

function normalizeAssignablePermissions(values: string[]): Permission[] {
  if (values.includes(SUPERADMIN_PERMISSION)) {
    throw new AppError(
      "Wildcard permission can only be used on the superadmin role",
      400,
    );
  }

  const unique = [...new Set(values)];
  const invalid = unique.filter((value) => !isKnownPermission(value));
  if (invalid.length > 0) {
    throw new AppError(`Unknown permissions: ${invalid.join(", ")}`, 400);
  }

  return unique as Permission[];
}

async function memberCountByRoleId(roleId: Types.ObjectId | string) {
  return StaffModel.countDocuments({ roleId });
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
}): Promise<PublicAdminRole> {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    description: role.description ?? "",
    permissions: role.permissions as RolePermission[],
    isSystem: role.isSystem,
    status: role.status,
    memberCount: await memberCountByRoleId(role.id),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

export function listPermissionCatalog() {
  return getPermissionCatalog();
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listRoles(
  input: PaginationInput,
  q?: string,
): Promise<PaginatedResult<PublicAdminRole>> {
  const filter: Record<string, unknown> = { status: "active" };
  const query = q?.trim();
  if (query) {
    const pattern = new RegExp(escapeRegex(query), "i");
    filter.$or = [
      { name: pattern },
      { slug: pattern },
      { description: pattern },
    ];
  }

  const [total, roles] = await Promise.all([
    RoleModel.countDocuments(filter),
    RoleModel.find(filter)
      .sort({ isSystem: -1, name: 1 })
      .skip(input.skip)
      .limit(input.limit),
  ]);

  return paginatedResult(
    await Promise.all(roles.map((role) => toPublicRole(role))),
    total,
    input.page,
    input.limit,
  );
}

export async function getRole(roleId: string) {
  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Role not found", 404);
  }

  const role = await RoleModel.findById(roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }

  return toPublicRole(role);
}

export async function createRole(input: unknown) {
  const data = createRoleSchema.parse(input);
  const permissions = normalizeAssignablePermissions(data.permissions);
  const baseSlug = slugify(data.name) || "role";

  let slug = baseSlug;
  let attempt = 1;
  while (await RoleModel.exists({ slug })) {
    attempt += 1;
    slug = `${baseSlug}_${attempt}`;
  }

  try {
    const role = await RoleModel.create({
      name: data.name,
      slug,
      description: data.description,
      permissions,
      isSystem: false,
      status: "active",
    });
    return toPublicRole(role);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: number }).code === 11000
    ) {
      throw new AppError("A role with this name already exists", 409);
    }
    throw error;
  }
}

export async function updateRole(roleId: string, input: unknown) {
  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Role not found", 404);
  }

  const data = updateRoleSchema.parse(input);
  const role = await RoleModel.findById(roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }

  if (role.slug === "superadmin") {
    throw new AppError("The superadmin role cannot be edited", 403);
  }

  if (data.name !== undefined) {
    role.name = data.name;
  }
  if (data.description !== undefined) {
    role.description = data.description;
  }
  if (data.permissions !== undefined) {
    role.permissions = normalizeAssignablePermissions(data.permissions);
  }

  await role.save();
  return toPublicRole(role);
}

export async function deleteRole(roleId: string) {
  if (!Types.ObjectId.isValid(roleId)) {
    throw new AppError("Role not found", 404);
  }

  const role = await RoleModel.findById(roleId);
  if (!role || role.status !== "active") {
    throw new AppError("Role not found", 404);
  }

  if (role.isSystem) {
    throw new AppError("System roles cannot be deleted", 403);
  }

  const members = await memberCountByRoleId(role.id);
  if (members > 0) {
    throw new AppError(
      "Reassign members before deleting this role",
      409,
    );
  }

  role.status = "archived";
  await role.save();

  return { id: role.id };
}
