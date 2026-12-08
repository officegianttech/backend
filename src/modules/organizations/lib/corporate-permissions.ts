/**
 * Canonical corporate workspace permission registry.
 * CorporateRole documents may only store keys from this list.
 */
export const CORPORATE_PERMISSIONS = [
  "marketplace.browse",
  "cart.manage",
  "cart.submit",
  "approvals.view",
  "approvals.approve",
  "orders.view_own",
  "orders.view_all",
  "orders.cancel",
  "orders.confirm_delivery",
  "budgets.view",
  "budgets.manage",
  "invoices.view",
  "invoices.pay",
  "spend.view",
  "policies.manage",
  "members.view",
  "members.invite",
  "members.manage",
  "roles.view",
  "roles.manage",
  "branches.view",
  "branches.manage",
  "company.manage",
  "settings.manage",
] as const;

export type CorporatePermission = (typeof CORPORATE_PERMISSIONS)[number];

const PERMISSION_SET = new Set<string>(CORPORATE_PERMISSIONS);

export function isKnownCorporatePermission(
  value: string,
): value is CorporatePermission {
  return PERMISSION_SET.has(value);
}

export function hasCorporatePermission(
  granted: readonly string[],
  required: CorporatePermission,
): boolean {
  return granted.includes(required);
}
