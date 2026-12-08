import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  ProductModel,
  PRODUCT_REJECT_REASON_LABELS,
  PRODUCT_REJECT_REASONS,
  PRODUCT_UNIT_LABELS,
  PRODUCT_UNITS,
  UNITS_WITH_PACK_SIZE,
  type Product,
  type ProductRejectReason,
  type ProductStatus,
  type ProductUnit,
} from "../models/product.js";
import {
  getCategorySummaries,
  requireActiveLeafCategory,
  type CategorySummary,
} from "./category-service.js";

const DEFAULT_LOW_STOCK_THRESHOLD = 20;
const DEFAULT_LEAD_TIME_DAYS = 1;
const DEFAULT_PRODUCT_IMAGE =
  "https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=800&q=80";

const PACK_SIZE_UNITS = new Set<ProductUnit>(UNITS_WITH_PACK_SIZE);

export function listProductUnits() {
  return PRODUCT_UNITS.map((value) => ({
    value,
    label: PRODUCT_UNIT_LABELS[value],
    needsPackSize: PACK_SIZE_UNITS.has(value),
  }));
}

function formatUnitLabel(unit: ProductUnit, unitsPerSell: number | null) {
  const name = PRODUCT_UNIT_LABELS[unit];
  if (PACK_SIZE_UNITS.has(unit) && unitsPerSell != null && unitsPerSell > 1) {
    return `${name} of ${unitsPerSell}`;
  }
  return name;
}

function normalizeUnitsPerSell(
  unit: ProductUnit,
  value: number | null | undefined,
) {
  if (!PACK_SIZE_UNITS.has(unit)) return null;
  if (value == null) return null;
  return Math.max(1, Math.floor(value));
}

const optionalMoneySchema = z
  .number()
  .finite()
  .nonnegative()
  .nullable()
  .optional();

const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .nullable()
  .optional();

/** Listing body. Status is server-managed; clients should not drive lifecycle here. */
const productInputSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a product name"),
    brand: z.string().trim().min(1, "Enter a brand"),
    sku: z.string().trim().min(1, "Enter a SKU"),
    categoryId: z.string().trim().min(1, "Select a subcategory"),
    description: z.string().trim().min(1, "Add a description"),
    unit: z.enum(PRODUCT_UNITS),
    unitsPerSell: z.number().finite().int().positive().nullable().optional(),
    unitPrice: z
      .number()
      .finite()
      .positive("Enter a price greater than 0"),
    compareAtPrice: optionalMoneySchema,
    saleStartsAt: dateKeySchema,
    saleEndsAt: dateKeySchema,
    costPrice: optionalMoneySchema,
    minOrderQty: z.number().finite().int().positive().nullable().optional(),
    lowStockThreshold: z
      .number()
      .finite()
      .int()
      .positive()
      .nullable()
      .optional(),
    stock: z.number().finite().int().nonnegative().nullable().optional(),
    images: z.array(z.string().trim().min(1)).min(1, "Add at least one product image"),
  })
  .superRefine((value, ctx) => {
    if (
      PACK_SIZE_UNITS.has(value.unit) &&
      (value.unitsPerSell == null || value.unitsPerSell < 1)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Enter how many items are in this sell unit",
        path: ["unitsPerSell"],
      });
    }

    if (
      value.compareAtPrice != null &&
      value.compareAtPrice > 0 &&
      value.compareAtPrice <= value.unitPrice
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Compare-at price must be higher than the selling price",
        path: ["compareAtPrice"],
      });
    }

    if (
      value.saleStartsAt &&
      value.saleEndsAt &&
      value.saleStartsAt > value.saleEndsAt
    ) {
      ctx.addIssue({
        code: "custom",
        message: "End date must be on or after the start date",
        path: ["saleEndsAt"],
      });
    }

    if (
      value.costPrice != null &&
      value.costPrice > 0 &&
      value.costPrice >= value.unitPrice
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Cost should be lower than the selling price",
        path: ["costPrice"],
      });
    }
  });

/** Vendor may only deactivate (active/pending → inactive). */
const vendorStatusSchema = z.object({
  status: z.literal("inactive"),
});

const stockSchema = z.object({
  stock: z.number().finite().int().nonnegative(),
});

export type VendorProductPayload = {
  id: string;
  name: string;
  brand: string;
  sku: string;
  categoryId: string;
  category: {
    id: string;
    slug: string;
    name: string;
    parent: CategorySummary;
  } | null;
  description: string;
  unit: ProductUnit;
  unitsPerSell: number | null;
  unitLabel: string;
  unitPrice: number;
  compareAtPrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  costPrice: number | null;
  minOrderQty: number;
  lowStockThreshold: number;
  images: string[];
  status: ProductStatus;
  reviewReason?: ProductRejectReason;
  reviewReasonLabel?: string;
  reviewNote?: string;
  leadTimeDays: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
};

function normalizeImages(images: string[]) {
  const cleaned = images.map((image) => image.trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : [DEFAULT_PRODUCT_IMAGE];
}

function normalizeOptionalMoney(value: number | null | undefined) {
  if (value == null) return null;
  return Math.max(0, Math.round(value));
}

function normalizeSaleFields(input: {
  unitPrice: number;
  compareAtPrice: number | null | undefined;
  saleStartsAt: string | null | undefined;
  saleEndsAt: string | null | undefined;
}) {
  const compareAtPrice = normalizeOptionalMoney(input.compareAtPrice);
  if (compareAtPrice == null || compareAtPrice <= input.unitPrice) {
    return {
      unitPrice: input.unitPrice,
      compareAtPrice: null,
      saleStartsAt: null,
      saleEndsAt: null,
    };
  }

  return {
    unitPrice: input.unitPrice,
    compareAtPrice,
    saleStartsAt: input.saleStartsAt?.trim() || null,
    saleEndsAt: input.saleEndsAt?.trim() || null,
  };
}

function sameImages(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  return a.every((image, index) => image === b[index]);
}

/** Buyer-visible / commercial fields that require re-review when changed on an active listing. */
function hasMaterialListingChanges(
  product: Product,
  next: {
    name: string;
    brand: string;
    sku: string;
    categoryId: string;
    description: string;
    unit: ProductUnit;
    unitsPerSell: number | null;
    unitPrice: number;
    compareAtPrice: number | null;
    saleStartsAt: string | null;
    saleEndsAt: string | null;
    images: string[];
  },
) {
  return (
    product.name !== next.name ||
    product.brand !== next.brand ||
    product.sku !== next.sku ||
    product.categoryId.toString() !== next.categoryId ||
    product.description !== next.description ||
    product.unit !== next.unit ||
    (product.unitsPerSell ?? null) !== next.unitsPerSell ||
    product.unitPrice !== next.unitPrice ||
    (product.compareAtPrice ?? null) !== next.compareAtPrice ||
    (product.saleStartsAt ?? null) !== next.saleStartsAt ||
    (product.saleEndsAt ?? null) !== next.saleEndsAt ||
    !sameImages(product.images ?? [], next.images)
  );
}

async function toProductPayload(
  product: Product,
  categoryMap?: Map<
    string,
    {
      category: CategorySummary;
      parent: CategorySummary;
    }
  >,
): Promise<VendorProductPayload> {
  const map =
    categoryMap ??
    (await getCategorySummaries([product.categoryId as Types.ObjectId]));
  const categoryInfo = map.get(product.categoryId.toString());
  const reviewReason =
    product.reviewReason &&
    (PRODUCT_REJECT_REASONS as readonly string[]).includes(product.reviewReason)
      ? (product.reviewReason as ProductRejectReason)
      : undefined;

  return {
    id: product._id.toString(),
    name: product.name,
    brand: product.brand,
    sku: product.sku,
    categoryId: product.categoryId.toString(),
    category: categoryInfo
      ? {
          id: categoryInfo.category.id,
          slug: categoryInfo.category.slug,
          name: categoryInfo.category.name,
          parent: categoryInfo.parent,
        }
      : null,
    description: product.description,
    unit: (product.unit as ProductUnit | undefined) ?? "each",
    unitsPerSell: product.unitsPerSell ?? null,
    unitLabel:
      product.unitLabel ||
      formatUnitLabel(
        (product.unit as ProductUnit | undefined) ?? "each",
        product.unitsPerSell ?? null,
      ),
    unitPrice: product.unitPrice,
    compareAtPrice: product.compareAtPrice ?? null,
    saleStartsAt: product.saleStartsAt ?? null,
    saleEndsAt: product.saleEndsAt ?? null,
    costPrice: product.costPrice ?? null,
    minOrderQty: product.minOrderQty,
    lowStockThreshold: product.lowStockThreshold,
    images: product.images ?? [],
    status: product.status as ProductStatus,
    reviewReason,
    reviewReasonLabel: reviewReason
      ? PRODUCT_REJECT_REASON_LABELS[reviewReason]
      : undefined,
    reviewNote: product.reviewNote?.trim() || undefined,
    leadTimeDays: product.leadTimeDays,
    stock: product.stock,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

async function assertUniqueSku(
  vendorId: string | null,
  sku: string,
  excludeProductId?: string,
) {
  const existing = await ProductModel.findOne({
    vendorId,
    sku: sku.toUpperCase(),
    ...(excludeProductId
      ? { _id: { $ne: excludeProductId } }
      : {}),
  }).select("_id");

  if (existing) {
    throw new AppError("A product with this SKU already exists", 409);
  }
}

export async function listVendorProducts(vendorId: string) {
  const products = await ProductModel.find({ vendorId })
    .sort({ updatedAt: -1 })
    .lean();

  const categoryMap = await getCategorySummaries(
    products.map((product) => product.categoryId as Types.ObjectId),
  );

  return Promise.all(
    products.map((product) =>
      toProductPayload(
        {
          ...product,
          _id: product._id,
          createdAt: product.createdAt,
          updatedAt: product.updatedAt,
        } as Product,
        categoryMap,
      ),
    ),
  );
}

export async function getVendorProduct(vendorId: string, productId: string) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const product = await ProductModel.findOne({
    _id: productId,
    vendorId,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  return toProductPayload(product);
}

async function createListing(input: {
  vendorId: string | null;
  body: unknown;
  status: ProductStatus;
}) {
  const parsed = productInputSchema.parse(input.body);
  await requireActiveLeafCategory(parsed.categoryId);
  await assertUniqueSku(input.vendorId, parsed.sku);

  const sale = normalizeSaleFields({
    unitPrice: Math.round(parsed.unitPrice),
    compareAtPrice: parsed.compareAtPrice,
    saleStartsAt: parsed.saleStartsAt,
    saleEndsAt: parsed.saleEndsAt,
  });

  const unitsPerSell = normalizeUnitsPerSell(parsed.unit, parsed.unitsPerSell);
  const publishedAt = input.status === "active" ? new Date() : null;

  const product = await ProductModel.create({
    vendorId: input.vendorId,
    name: parsed.name,
    brand: parsed.brand,
    sku: parsed.sku.toUpperCase(),
    categoryId: parsed.categoryId,
    description: parsed.description,
    unit: parsed.unit,
    unitsPerSell,
    unitLabel: formatUnitLabel(parsed.unit, unitsPerSell),
    ...sale,
    costPrice: normalizeOptionalMoney(parsed.costPrice),
    minOrderQty: Math.max(1, Math.floor(parsed.minOrderQty ?? 1)),
    lowStockThreshold: Math.max(
      1,
      Math.floor(parsed.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD),
    ),
    images: normalizeImages(parsed.images),
    status: input.status,
    publishedAt,
    leadTimeDays: DEFAULT_LEAD_TIME_DAYS,
    stock: Math.max(0, Math.floor(parsed.stock ?? 0)),
  });

  return toProductPayload(product);
}

export async function createVendorProduct(vendorId: string, input: unknown) {
  return createListing({
    vendorId,
    body: input,
    status: "inactive",
  });
}

const firstPartyIntentSchema = z.object({
  intent: z.enum(["draft", "publish"]),
});

export async function createFirstPartyProduct(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new AppError("Invalid listing body", 400);
  }

  const body = input as Record<string, unknown>;
  const { intent } = firstPartyIntentSchema.parse(body);
  const { intent: _intent, ...listing } = body;

  return createListing({
    vendorId: null,
    body: listing,
    status: intent === "publish" ? "active" : "inactive",
  });
}

export async function updateVendorProduct(
  vendorId: string,
  productId: string,
  input: unknown,
) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const parsed = productInputSchema.parse(input);
  const product = await ProductModel.findOne({
    _id: productId,
    vendorId,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  await requireActiveLeafCategory(parsed.categoryId);
  await assertUniqueSku(vendorId, parsed.sku, product.id);

  const sale = normalizeSaleFields({
    unitPrice: Math.round(parsed.unitPrice),
    compareAtPrice: parsed.compareAtPrice,
    saleStartsAt: parsed.saleStartsAt,
    saleEndsAt: parsed.saleEndsAt,
  });

  const unitsPerSell = normalizeUnitsPerSell(parsed.unit, parsed.unitsPerSell);
  const images = normalizeImages(parsed.images);

  const materialChanged = hasMaterialListingChanges(product, {
    name: parsed.name,
    brand: parsed.brand,
    sku: parsed.sku.toUpperCase(),
    categoryId: parsed.categoryId,
    description: parsed.description,
    unit: parsed.unit,
    unitsPerSell,
    unitPrice: sale.unitPrice,
    compareAtPrice: sale.compareAtPrice,
    saleStartsAt: sale.saleStartsAt,
    saleEndsAt: sale.saleEndsAt,
    images,
  });

  product.name = parsed.name;
  product.brand = parsed.brand;
  product.sku = parsed.sku.toUpperCase();
  product.categoryId = new Types.ObjectId(parsed.categoryId);
  product.description = parsed.description;
  product.unit = parsed.unit;
  product.unitsPerSell = unitsPerSell;
  product.unitLabel = formatUnitLabel(parsed.unit, unitsPerSell);
  product.unitPrice = sale.unitPrice;
  product.compareAtPrice = sale.compareAtPrice;
  product.saleStartsAt = sale.saleStartsAt;
  product.saleEndsAt = sale.saleEndsAt;
  product.costPrice = normalizeOptionalMoney(parsed.costPrice);
  product.minOrderQty = Math.max(1, Math.floor(parsed.minOrderQty ?? 1));
  product.lowStockThreshold = Math.max(
    1,
    Math.floor(parsed.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD),
  );
  product.images = images;
  product.stock = Math.max(0, Math.floor(parsed.stock ?? product.stock));

  if (product.status === "active" && materialChanged) {
    product.status = "pending_review";
    product.set("reviewReason", undefined);
    product.set("reviewNote", undefined);
    product.reviewedAt = null;
    product.reviewedBy = null;
    product.publishedAt = null;
  }

  try {
    await product.save();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new AppError("A product with this SKU already exists", 409);
    }
    throw error;
  }

  return toProductPayload(product);
}

export async function setVendorProductStatus(
  vendorId: string,
  productId: string,
  input: unknown,
) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  vendorStatusSchema.parse(input);
  const product = await ProductModel.findOne({
    _id: productId,
    vendorId,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  if (product.status !== "active" && product.status !== "pending_review") {
    throw new AppError("Only active or pending listings can be deactivated", 409);
  }

  product.status = "inactive";
  await product.save();
  return toProductPayload(product);
}

export async function setVendorProductStock(
  vendorId: string,
  productId: string,
  input: unknown,
) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const parsed = stockSchema.parse(input);
  const product = await ProductModel.findOne({
    _id: productId,
    vendorId,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  product.stock = parsed.stock;
  await product.save();
  return toProductPayload(product);
}

export async function submitVendorProductForReview(
  vendorId: string,
  productId: string,
) {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const product = await ProductModel.findOne({
    _id: productId,
    vendorId,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  if (product.status === "pending_review") {
    return toProductPayload(product);
  }

  if (product.status !== "inactive" && product.status !== "rejected") {
    throw new AppError(
      "Only inactive or rejected listings can be submitted for review",
      409,
    );
  }

  product.status = "pending_review";
  product.set("reviewReason", undefined);
  product.set("reviewNote", undefined);
  product.reviewedAt = null;
  product.reviewedBy = null;
  await product.save();
  return toProductPayload(product);
}
