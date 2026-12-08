import { Types } from "mongoose";
import { CategoryModel } from "../../catalog/models/category.js";
import { ProductModel } from "../../catalog/models/product.js";
import { FulfillmentModel } from "../models/fulfillment.js";
import { RequisitionModel } from "../models/requisition.js";

function primaryProductImageUrl(images: unknown): string {
  if (!Array.isArray(images)) return "";
  const first = images.find(
    (image) => typeof image === "string" && image.trim().length > 0,
  );
  return typeof first === "string" ? first.trim() : "";
}

type ProductSnapshot = {
  sku: string;
  imageUrl: string;
  categoryId: string | null;
};

type LineLike = {
  productId?: Types.ObjectId | string | null;
  sku?: string | null;
  categoryName?: string | null;
  imageUrl?: string | null;
};

function needsBackfill(line: LineLike) {
  return (
    !(line.sku?.trim() || "") ||
    !(line.categoryName?.trim() || "") ||
    !(line.imageUrl?.trim() || "")
  );
}

function applySnapshot(
  line: LineLike,
  product: ProductSnapshot | undefined,
  categoryById: Map<string, string>,
) {
  if (!product) return false;

  let changed = false;
  if (!(line.sku?.trim() || "") && product.sku) {
    line.sku = product.sku;
    changed = true;
  }
  if (!(line.imageUrl?.trim() || "") && product.imageUrl) {
    line.imageUrl = product.imageUrl;
    changed = true;
  }
  if (!(line.categoryName?.trim() || "") && product.categoryId) {
    const categoryName = categoryById.get(product.categoryId) || "";
    if (categoryName) {
      line.categoryName = categoryName;
      changed = true;
    }
  }
  return changed;
}

/**
 * Backfill empty sku / imageUrl / categoryName on requisition + fulfillment lines
 * from the live Product (+ Category) catalog. Safe to run repeatedly.
 */
export async function migrateLineSnapshots() {
  const products = await ProductModel.find({})
    .select("_id sku images categoryId")
    .lean();

  const productById = new Map<string, ProductSnapshot>();
  const categoryIds = new Set<string>();

  for (const product of products) {
    const categoryId = product.categoryId
      ? String(product.categoryId)
      : null;
    if (categoryId) categoryIds.add(categoryId);
    productById.set(String(product._id), {
      sku: product.sku?.trim() || "",
      imageUrl: primaryProductImageUrl(product.images),
      categoryId,
    });
  }

  const categories = await CategoryModel.find({
    _id: { $in: [...categoryIds] },
  })
    .select("_id name")
    .lean();
  const categoryById = new Map(
    categories.map((category) => [
      String(category._id),
      category.name?.trim() || "",
    ]),
  );

  let requisitionsUpdated = 0;
  let requisitionLinesUpdated = 0;
  let fulfillmentsUpdated = 0;
  let fulfillmentLinesUpdated = 0;

  const requisitions = await RequisitionModel.find({}).select("lines");
  for (const requisition of requisitions) {
    let dirty = false;
    for (const line of requisition.lines) {
      if (!needsBackfill(line)) continue;
      const product = productById.get(String(line.productId));
      if (applySnapshot(line, product, categoryById)) {
        dirty = true;
        requisitionLinesUpdated += 1;
      }
    }
    if (dirty) {
      await requisition.save();
      requisitionsUpdated += 1;
    }
  }

  const fulfillments = await FulfillmentModel.find({}).select("lines");
  for (const fulfillment of fulfillments) {
    let dirty = false;
    for (const line of fulfillment.lines) {
      if (!needsBackfill(line)) continue;
      const product = productById.get(String(line.productId));
      if (applySnapshot(line, product, categoryById)) {
        dirty = true;
        fulfillmentLinesUpdated += 1;
      }
    }
    if (dirty) {
      await fulfillment.save();
      fulfillmentsUpdated += 1;
    }
  }

  return {
    requisitionsUpdated,
    requisitionLinesUpdated,
    fulfillmentsUpdated,
    fulfillmentLinesUpdated,
  };
}
