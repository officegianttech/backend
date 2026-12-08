/**
 * Canonical staff permission registry.
 * Role documents may only store keys from this list (plus "*").
 */
export const PERMISSIONS = [
  "dashboard.read",
  "corporates.read",
  "corporates.manage",
  "vendors.read",
  "vendors.review",
  "vendors.manage",
  "products.read",
  "products.review",
  "products.manage",
  "categories.read",
  "categories.manage",
  "orders.read",
  "orders.manage",
  "invoices.read",
  "invoices.manage",
  "riders.read",
  "riders.manage",
  "settlements.read",
  "settlements.manage",
  "payouts.read",
  "payouts.manage",
  "disputes.read",
  "disputes.manage",
  "staff.read",
  "staff.manage",
  "roles.read",
  "roles.manage",
  "settings.read",
  "settings.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Wildcard granted only to the system superadmin role. */
export const SUPERADMIN_PERMISSION = "*" as const;

export type RolePermission = Permission | typeof SUPERADMIN_PERMISSION;

const PERMISSION_SET = new Set<string>(PERMISSIONS);

export function isKnownPermission(value: string): value is Permission {
  return PERMISSION_SET.has(value);
}

export function hasPermission(
  granted: readonly string[],
  required: Permission,
): boolean {
  if (granted.includes(SUPERADMIN_PERMISSION)) return true;
  return granted.includes(required);
}
