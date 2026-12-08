import { PERMISSIONS, SUPERADMIN_PERMISSION } from "../lib/permissions.js";
import {
  RoleModel,
  SYSTEM_ROLE_SLUGS,
  type SystemRoleSlug,
} from "../models/role.js";

const SYSTEM_ROLE_DEFINITIONS = {
  superadmin: {
    name: "Superadmin",
    description: "Full access to the Office Giant back office.",
    permissions: [SUPERADMIN_PERMISSION],
  },
  ops_admin: {
    name: "Ops admin",
    description: "Day-to-day marketplace operations.",
    permissions: PERMISSIONS.filter(
      (permission) =>
        !permission.startsWith("staff.") && !permission.startsWith("roles."),
    ),
  },
} as const satisfies Record<
  SystemRoleSlug,
  {
    name: string;
    description: string;
    permissions: readonly string[];
  }
>;

export async function seedSystemRoles() {
  const roles = [];

  for (const slug of SYSTEM_ROLE_SLUGS) {
    const definition = SYSTEM_ROLE_DEFINITIONS[slug];
    const role = await RoleModel.findOneAndUpdate(
      { slug },
      {
        $set: {
          name: definition.name,
          slug,
          description: definition.description,
          permissions: [...definition.permissions],
          isSystem: true,
          status: "active",
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
      },
    );
    roles.push(role);
  }

  return roles;
}

export async function getSystemRoleBySlug(slug: SystemRoleSlug) {
  const role = await RoleModel.findOne({ slug, status: "active" });
  if (!role) {
    throw new Error(`System role missing: ${slug}. Run seed:staff first.`);
  }
  return role;
}
