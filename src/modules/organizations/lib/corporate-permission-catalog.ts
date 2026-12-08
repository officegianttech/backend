import {
  CORPORATE_PERMISSIONS,
  type CorporatePermission,
} from "./corporate-permissions.js";

export type CorporatePermissionCategoryId =
  | "marketplace"
  | "approvals"
  | "orders"
  | "delivery"
  | "finance"
  | "workspace"
  | "company";

type PermissionMeta = {
  key: CorporatePermission;
  resourceId: string;
  resourceLabel: string;
  actionLabel: string;
  category: CorporatePermissionCategoryId;
};

const PERMISSION_META: Record<CorporatePermission, Omit<PermissionMeta, "key">> =
  {
    "marketplace.browse": {
      resourceId: "marketplace",
      resourceLabel: "Marketplace",
      actionLabel: "Can browse",
      category: "marketplace",
    },
    "cart.manage": {
      resourceId: "cart",
      resourceLabel: "Cart",
      actionLabel: "Can manage",
      category: "marketplace",
    },
    "cart.submit": {
      resourceId: "cart",
      resourceLabel: "Cart",
      actionLabel: "Can submit",
      category: "marketplace",
    },
    "approvals.view": {
      resourceId: "approvals",
      resourceLabel: "Approvals",
      actionLabel: "Can view",
      category: "approvals",
    },
    "approvals.approve": {
      resourceId: "approvals",
      resourceLabel: "Approvals",
      actionLabel: "Can approve",
      category: "approvals",
    },
    "orders.view_own": {
      resourceId: "orders",
      resourceLabel: "Orders",
      actionLabel: "Can view own",
      category: "orders",
    },
    "orders.view_all": {
      resourceId: "orders",
      resourceLabel: "Orders",
      actionLabel: "Can view all",
      category: "orders",
    },
    "orders.cancel": {
      resourceId: "orders",
      resourceLabel: "Orders",
      actionLabel: "Can cancel",
      category: "orders",
    },
    "orders.confirm_delivery": {
      resourceId: "delivery",
      resourceLabel: "Delivery",
      actionLabel: "Can confirm",
      category: "delivery",
    },
    "budgets.view": {
      resourceId: "budgets",
      resourceLabel: "Budgets",
      actionLabel: "Can view",
      category: "finance",
    },
    "budgets.manage": {
      resourceId: "budgets",
      resourceLabel: "Budgets",
      actionLabel: "Can manage",
      category: "finance",
    },
    "invoices.view": {
      resourceId: "invoices",
      resourceLabel: "Invoices",
      actionLabel: "Can view",
      category: "finance",
    },
    "invoices.pay": {
      resourceId: "invoices",
      resourceLabel: "Invoices",
      actionLabel: "Can pay",
      category: "finance",
    },
    "spend.view": {
      resourceId: "spend",
      resourceLabel: "Spend reports",
      actionLabel: "Can view",
      category: "finance",
    },
    "policies.manage": {
      resourceId: "policies",
      resourceLabel: "Policies",
      actionLabel: "Can manage",
      category: "finance",
    },
    "members.view": {
      resourceId: "members",
      resourceLabel: "Members",
      actionLabel: "Can view",
      category: "workspace",
    },
    "members.invite": {
      resourceId: "members",
      resourceLabel: "Members",
      actionLabel: "Can invite",
      category: "workspace",
    },
    "members.manage": {
      resourceId: "members",
      resourceLabel: "Members",
      actionLabel: "Can manage",
      category: "workspace",
    },
    "roles.view": {
      resourceId: "roles",
      resourceLabel: "Roles",
      actionLabel: "Can view",
      category: "workspace",
    },
    "roles.manage": {
      resourceId: "roles",
      resourceLabel: "Roles",
      actionLabel: "Can manage",
      category: "workspace",
    },
    "branches.view": {
      resourceId: "branches",
      resourceLabel: "Branches",
      actionLabel: "Can view",
      category: "workspace",
    },
    "branches.manage": {
      resourceId: "branches",
      resourceLabel: "Branches",
      actionLabel: "Can manage",
      category: "workspace",
    },
    "company.manage": {
      resourceId: "company",
      resourceLabel: "Company profile",
      actionLabel: "Can manage",
      category: "company",
    },
    "settings.manage": {
      resourceId: "settings",
      resourceLabel: "Workspace settings",
      actionLabel: "Can manage",
      category: "company",
    },
  };

const CATEGORY_LABELS: Record<CorporatePermissionCategoryId, string> = {
  marketplace: "Marketplace & cart",
  approvals: "Approvals",
  orders: "Orders",
  delivery: "Delivery",
  finance: "Spend & finance",
  workspace: "Workspace",
  company: "Company & settings",
};

const CATEGORY_ORDER: CorporatePermissionCategoryId[] = [
  "marketplace",
  "approvals",
  "orders",
  "delivery",
  "finance",
  "workspace",
  "company",
];

/** Stable resource order within each category. */
const RESOURCE_ORDER = [
  "marketplace",
  "cart",
  "approvals",
  "orders",
  "delivery",
  "budgets",
  "invoices",
  "spend",
  "policies",
  "members",
  "roles",
  "branches",
  "company",
  "settings",
] as const;

export function getCorporatePermissionCatalog() {
  const resourcesByCategory = new Map<
    CorporatePermissionCategoryId,
    Map<
      string,
      {
        id: string;
        label: string;
        actions: {
          key: CorporatePermission;
          label: string;
        }[];
      }
    >
  >();

  for (const category of CATEGORY_ORDER) {
    resourcesByCategory.set(category, new Map());
  }

  for (const key of CORPORATE_PERMISSIONS) {
    const meta = PERMISSION_META[key];
    const categoryResources = resourcesByCategory.get(meta.category);
    if (!categoryResources) continue;

    const existing = categoryResources.get(meta.resourceId) ?? {
      id: meta.resourceId,
      label: meta.resourceLabel,
      actions: [],
    };

    existing.actions.push({
      key,
      label: meta.actionLabel,
    });
    categoryResources.set(meta.resourceId, existing);
  }

  const categories = CATEGORY_ORDER.map((categoryId) => {
    const resourceMap = resourcesByCategory.get(categoryId)!;
    const resources = RESOURCE_ORDER.filter((id) => resourceMap.has(id)).map(
      (id) => resourceMap.get(id)!,
    );

    return {
      id: categoryId,
      label: CATEGORY_LABELS[categoryId],
      resources,
    };
  }).filter((category) => category.resources.length > 0);

  return {
    permissions: CORPORATE_PERMISSIONS.map((key) => ({
      key,
      label: PERMISSION_META[key].actionLabel,
      resourceId: PERMISSION_META[key].resourceId,
      resourceLabel: PERMISSION_META[key].resourceLabel,
      category: PERMISSION_META[key].category,
    })),
    categories,
  };
}
