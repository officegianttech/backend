import type { ClientSession, Types } from "mongoose";
import {
  CORPORATE_PERMISSIONS,
  type CorporatePermission,
} from "../lib/corporate-permissions.js";
import {
  CorporateRoleModel,
  CORPORATE_SYSTEM_ROLE_SLUGS,
  type CorporateSystemRoleSlug,
} from "../models/corporate-role.js";

const SYSTEM_ROLE_DEFINITIONS = {
  administrator: {
    name: "Administrator",
    description: "Full access to run the corporate workspace.",
    permissions: [...CORPORATE_PERMISSIONS],
  },
  finance_officer: {
    name: "Finance officer",
    description: "Budgets, invoices, spend, and buying policies.",
    permissions: [
      "marketplace.browse",
      "approvals.view",
      "orders.view_all",
      "budgets.view",
      "budgets.manage",
      "invoices.view",
      "invoices.pay",
      "spend.view",
      "policies.manage",
      "members.view",
      "roles.view",
      "branches.view",
    ] satisfies CorporatePermission[],
  },
  approval_officer: {
    name: "Approval officer",
    description: "Review and decide on purchase requests.",
    permissions: [
      "marketplace.browse",
      "approvals.view",
      "approvals.approve",
      "orders.view_own",
      "orders.view_all",
      "invoices.view",
      "invoices.pay",
      "spend.view",
      "members.view",
      "roles.view",
      "branches.view",
    ] satisfies CorporatePermission[],
  },
  request_officer: {
    name: "Request officer",
    description: "Browse the marketplace and submit purchase requests.",
    permissions: [
      "marketplace.browse",
      "cart.manage",
      "cart.submit",
      "orders.view_own",
      "orders.confirm_delivery",
      "branches.view",
    ] satisfies CorporatePermission[],
  },
} as const satisfies Record<
  CorporateSystemRoleSlug,
  {
    name: string;
    description: string;
    permissions: readonly CorporatePermission[];
  }
>;

export async function seedCorporateRoles(
  corporateId: Types.ObjectId,
  session?: ClientSession,
) {
  const roles = [];

  for (const slug of CORPORATE_SYSTEM_ROLE_SLUGS) {
    const definition = SYSTEM_ROLE_DEFINITIONS[slug];
    const role = await CorporateRoleModel.findOneAndUpdate(
      { corporateId, slug },
      {
        $set: {
          corporateId,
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
        session,
      },
    );
    roles.push(role);
  }

  return roles;
}

export async function getCorporateSystemRole(
  corporateId: Types.ObjectId,
  slug: CorporateSystemRoleSlug,
  session?: ClientSession,
) {
  const role = await CorporateRoleModel.findOne({
    corporateId,
    slug,
    status: "active",
  }).session(session ?? null);

  if (!role) {
    throw new Error(
      `Corporate system role missing: ${slug} for ${corporateId.toString()}`,
    );
  }

  return role;
}
