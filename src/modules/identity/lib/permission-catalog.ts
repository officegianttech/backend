import { PERMISSIONS, type Permission } from "./permissions.js";

export type PermissionGroupId =
  | "dashboard"
  | "corporates"
  | "vendors"
  | "products"
  | "categories"
  | "orders"
  | "invoices"
  | "riders"
  | "settlements"
  | "payouts"
  | "disputes"
  | "staff"
  | "roles"
  | "settings";

type PermissionMeta = {
  key: Permission;
  label: string;
  group: PermissionGroupId;
};

const PERMISSION_META: Record<Permission, Omit<PermissionMeta, "key">> = {
  "dashboard.read": { label: "View dashboard", group: "dashboard" },
  "corporates.read": { label: "View corporates", group: "corporates" },
  "corporates.manage": { label: "Manage corporates", group: "corporates" },
  "vendors.read": { label: "View vendors", group: "vendors" },
  "vendors.review": { label: "Review vendors", group: "vendors" },
  "vendors.manage": { label: "Manage vendors", group: "vendors" },
  "products.read": { label: "View products", group: "products" },
  "products.review": { label: "Review products", group: "products" },
  "products.manage": { label: "Manage products", group: "products" },
  "categories.read": { label: "View categories", group: "categories" },
  "categories.manage": { label: "Manage categories", group: "categories" },
  "orders.read": { label: "View orders", group: "orders" },
  "orders.manage": { label: "Manage orders", group: "orders" },
  "invoices.read": { label: "View invoices", group: "invoices" },
  "invoices.manage": { label: "Manage invoices", group: "invoices" },
  "riders.read": { label: "View riders", group: "riders" },
  "riders.manage": { label: "Manage riders", group: "riders" },
  "settlements.read": { label: "View settlements", group: "settlements" },
  "settlements.manage": { label: "Manage settlements", group: "settlements" },
  "payouts.read": { label: "View payouts", group: "payouts" },
  "payouts.manage": { label: "Manage payouts", group: "payouts" },
  "disputes.read": { label: "View disputes", group: "disputes" },
  "disputes.manage": { label: "Manage disputes", group: "disputes" },
  "staff.read": { label: "View members", group: "staff" },
  "staff.manage": { label: "Manage members", group: "staff" },
  "roles.read": { label: "View roles", group: "roles" },
  "roles.manage": { label: "Manage roles", group: "roles" },
  "settings.read": { label: "View settings", group: "settings" },
  "settings.manage": { label: "Manage settings", group: "settings" },
};

const GROUP_LABELS: Record<PermissionGroupId, string> = {
  dashboard: "Dashboard",
  corporates: "Corporates",
  vendors: "Vendors",
  products: "Products",
  categories: "Categories",
  orders: "Orders",
  invoices: "Invoices",
  riders: "Riders",
  settlements: "Settlements",
  payouts: "Payouts",
  disputes: "Disputes",
  staff: "Members",
  roles: "Roles & access",
  settings: "Settings",
};

const GROUP_ORDER: PermissionGroupId[] = [
  "dashboard",
  "corporates",
  "vendors",
  "products",
  "categories",
  "orders",
  "invoices",
  "riders",
  "settlements",
  "payouts",
  "disputes",
  "staff",
  "roles",
  "settings",
];

export function getPermissionCatalog() {
  const grouped = new Map<
    PermissionGroupId,
    { id: PermissionGroupId; label: string; permissions: PermissionMeta[] }
  >();

  for (const group of GROUP_ORDER) {
    grouped.set(group, {
      id: group,
      label: GROUP_LABELS[group],
      permissions: [],
    });
  }

  for (const key of PERMISSIONS) {
    const meta = PERMISSION_META[key];
    grouped.get(meta.group)?.permissions.push({
      key,
      label: meta.label,
      group: meta.group,
    });
  }

  return {
    permissions: PERMISSIONS.map((key) => ({
      key,
      label: PERMISSION_META[key].label,
      group: PERMISSION_META[key].group,
    })),
    groups: GROUP_ORDER.map((id) => grouped.get(id)!),
  };
}
