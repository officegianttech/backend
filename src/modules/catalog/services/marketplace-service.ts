import { Types } from "mongoose";
import { z } from "zod";
import {
  paginatedResult,
  parsePagination,
  type PaginatedResult,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import {
  ProductModel,
  type ProductUnit,
} from "../models/product.js";
import { CategoryModel } from "../models/category.js";
import {
  getCategorySummaries,
  listCategoryTree,
  type CategorySummary,
} from "./category-service.js";

export const MARKETPLACE_PRODUCT_SORTS = [
  "newest",
  "name-asc",
  "name-desc",
  "price-low",
  "price-high",
] as const;

export type MarketplaceProductSort = (typeof MARKETPLACE_PRODUCT_SORTS)[number];

/** Buyer-facing catalog DTO — never includes supply partners. */
export type MarketplaceProduct = {
  id: string;
  name: string;
  brand: string;
  sku: string;
  description: string;
  unit: ProductUnit;
  unitsPerSell: number | null;
  unitLabel: string;
  unitPrice: number;
  compareAtPrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  minOrderQty: number;
  images: string[];
  leadTimeDays: number;
  stock: number;
  category: {
    id: string;
    slug: string;
    name: string;
    parent: CategorySummary | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  minPrice: z.coerce.number().finite().min(0).optional(),
  maxPrice: z.coerce.number().finite().min(0).optional(),
  maxLeadTimeDays: z.coerce.number().int().min(0).optional(),
  sort: z.enum(MARKETPLACE_PRODUCT_SORTS).optional().default("newest"),
});

function productSort(sort: MarketplaceProductSort): Record<string, 1 | -1> {
  switch (sort) {
    case "name-asc":
      return { name: 1 };
    case "name-desc":
      return { name: -1 };
    case "price-high":
      return { unitPrice: -1 };
    case "price-low":
      return { unitPrice: 1 };
    case "newest":
    default:
      return { publishedAt: -1, updatedAt: -1 };
  }
}

async function resolveOneCategoryId(
  categoryId: string,
): Promise<Types.ObjectId[]> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError("Invalid category", 400);
  }

  const category = await CategoryModel.findOne({
    _id: categoryId,
    status: "active",
  }).select("_id level");

  if (!category) {
    throw new AppError("Category not found", 404);
  }

  if (category.level === 2) {
    return [category._id];
  }

  const children = await CategoryModel.find({
    parentId: category._id,
    status: "active",
    level: 2,
  }).select("_id");

  return children.map((child) => child._id);
}

async function resolveCategoryIds(
  categoryId: string | undefined,
): Promise<Types.ObjectId[] | undefined> {
  if (!categoryId) return undefined;

  const ids = categoryId
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (ids.length === 0) return undefined;

  const resolved = await Promise.all(ids.map((id) => resolveOneCategoryId(id)));
  return [...new Set(resolved.flat().map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
}

async function approvedVendorIds() {
  const vendors = await VendorModel.find({ status: "approved" }).select("_id");
  return vendors.map((vendor) => vendor._id);
}

/** Active catalog visible to buyers: OG 1P or sourced from an approved partner. */
async function buyerVisibleProductFilter(): Promise<Record<string, unknown>> {
  const vendorIds = await approvedVendorIds();
  return {
    status: "active",
    $or: [
      { vendorId: null },
      { vendorId: { $exists: false } },
      ...(vendorIds.length > 0 ? [{ vendorId: { $in: vendorIds } }] : []),
    ],
  };
}

function toMarketplaceProduct(
  product: {
    id: string;
    name: string;
    brand: string;
    sku: string;
    description: string;
    unit?: ProductUnit | string | null;
    unitsPerSell?: number | null;
    unitLabel?: string | null;
    unitPrice: number;
    compareAtPrice?: number | null;
    saleStartsAt?: string | null;
    saleEndsAt?: string | null;
    minOrderQty: number;
    images?: string[] | null;
    leadTimeDays: number;
    stock: number;
    categoryId: Types.ObjectId | string;
    createdAt: Date;
    updatedAt: Date;
  },
  categoryInfo:
    | {
        category: CategorySummary;
        parent: CategorySummary;
      }
    | undefined,
): MarketplaceProduct {
  const unit = (product.unit as ProductUnit | undefined) ?? "each";
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    sku: product.sku,
    description: product.description,
    unit,
    unitsPerSell: product.unitsPerSell ?? null,
    unitLabel: product.unitLabel?.trim() || unit,
    unitPrice: product.unitPrice,
    compareAtPrice: product.compareAtPrice ?? null,
    saleStartsAt: product.saleStartsAt ?? null,
    saleEndsAt: product.saleEndsAt ?? null,
    minOrderQty: product.minOrderQty,
    images: product.images ?? [],
    leadTimeDays: product.leadTimeDays,
    stock: product.stock,
    category: categoryInfo
      ? {
          id: categoryInfo.category.id,
          slug: categoryInfo.category.slug,
          name: categoryInfo.category.name,
          parent: categoryInfo.parent,
        }
      : null,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export async function listMarketplaceCategories() {
  return listCategoryTree();
}

export async function listMarketplaceProducts(query: Record<string, unknown>) {
  const pagination = parsePagination(query);
  const filters = listQuerySchema.parse(query);

  if (
    filters.minPrice !== undefined &&
    filters.maxPrice !== undefined &&
    filters.minPrice > filters.maxPrice
  ) {
    throw new AppError("minPrice cannot be greater than maxPrice", 400);
  }

  const [visibility, categoryIds] = await Promise.all([
    buyerVisibleProductFilter(),
    resolveCategoryIds(filters.categoryId),
  ]);

  const andClauses: Record<string, unknown>[] = [visibility];

  if (categoryIds) {
    andClauses.push({ categoryId: { $in: categoryIds } });
  }

  if (filters.brand) {
    andClauses.push({
      brand: new RegExp(
        `^${filters.brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i",
      ),
    });
  }

  if (filters.q) {
    const term = filters.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    andClauses.push({
      $or: [
        { name: { $regex: term, $options: "i" } },
        { brand: { $regex: term, $options: "i" } },
        { sku: { $regex: term, $options: "i" } },
        { description: { $regex: term, $options: "i" } },
      ],
    });
  }

  const filter: Record<string, unknown> =
    andClauses.length === 1 ? andClauses[0]! : { $and: andClauses };

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    filter.unitPrice = {
      ...(filters.minPrice !== undefined ? { $gte: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { $lte: filters.maxPrice } : {}),
    };
  }

  if (filters.maxLeadTimeDays !== undefined) {
    filter.leadTimeDays = { $lte: filters.maxLeadTimeDays };
  }

  const [total, products] = await Promise.all([
    ProductModel.countDocuments(filter),
    ProductModel.find(filter)
      .sort(productSort(filters.sort))
      .skip(pagination.skip)
      .limit(pagination.limit),
  ]);

  const productCategoryIds = products.map(
    (product) => product.categoryId as Types.ObjectId,
  );
  const categoryMap = await getCategorySummaries(productCategoryIds);

  const items = products.map((product) =>
    toMarketplaceProduct(
      product,
      categoryMap.get(product.categoryId.toString()),
    ),
  );

  return paginatedResult(
    items,
    total,
    pagination.page,
    pagination.limit,
  ) satisfies PaginatedResult<MarketplaceProduct>;
}

export async function getMarketplaceProduct(productId: string) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const product = await ProductModel.findOne({
    _id: productId,
    status: "active",
  });

  if (!product) {
    throw new AppError("Product not found", 404);
  }

  // Sourced listings must still have an approved partner; 1P needs none.
  if (product.vendorId) {
    const vendor = await VendorModel.findOne({
      _id: product.vendorId,
      status: "approved",
    }).select("_id");
    if (!vendor) {
      throw new AppError("Product not found", 404);
    }
  }

  const categoryMap = await getCategorySummaries([
    product.categoryId as Types.ObjectId,
  ]);

  return toMarketplaceProduct(
    product,
    categoryMap.get(product.categoryId.toString()),
  );
}
