import { Types, type HydratedDocument } from "mongoose";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { CategoryModel, type Category } from "../models/category.js";

export type CategorySummary = {
  id: string;
  slug: string;
  name: string;
};

export type CategoryTreeGroup = CategorySummary & {
  children: CategorySummary[];
};

function toSummary(
  category: Pick<Category, "slug" | "name"> & { _id: Types.ObjectId },
): CategorySummary {
  return {
    id: category._id.toString(),
    slug: category.slug,
    name: category.name,
  };
}

export async function listCategoryTree(): Promise<CategoryTreeGroup[]> {
  const categories = await CategoryModel.find({ status: "active" })
    .sort({ level: 1, sortOrder: 1, name: 1 })
    .lean();

  const groups = categories.filter((category) => category.level === 1);
  const children = categories.filter((category) => category.level === 2);

  const childrenByParent = new Map<string, CategorySummary[]>();
  for (const child of children) {
    if (!child.parentId) continue;
    const parentKey = child.parentId.toString();
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(toSummary(child));
    childrenByParent.set(parentKey, list);
  }

  return groups.map((group) => ({
    ...toSummary(group),
    children: childrenByParent.get(group._id.toString()) ?? [],
  }));
}

export async function requireActiveLeafCategory(categoryId: string) {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError("Select a valid subcategory", 400);
  }

  const category = await CategoryModel.findById(categoryId);
  if (!category || category.status !== "active") {
    throw new AppError("Category not found", 404);
  }
  if (category.level !== 2 || !category.parentId) {
    throw new AppError("Products must use a subcategory", 400);
  }

  const parent = await CategoryModel.findById(category.parentId);
  if (!parent || parent.status !== "active" || parent.level !== 1) {
    throw new AppError("Category parent is invalid", 400);
  }

  return {
    category: category as HydratedDocument<Category>,
    parent: parent as HydratedDocument<Category>,
  };
}

export async function getCategorySummaries(categoryIds: Types.ObjectId[]) {
  if (categoryIds.length === 0) {
    return new Map<
      string,
      {
        category: CategorySummary;
        parent: CategorySummary;
      }
    >();
  }

  const leaves = await CategoryModel.find({
    _id: { $in: categoryIds },
  }).lean();

  const parentIds = leaves
    .map((leaf) => leaf.parentId)
    .filter((id): id is Types.ObjectId => Boolean(id));

  const parents = await CategoryModel.find({
    _id: { $in: parentIds },
  }).lean();

  const parentById = new Map(
    parents.map((parent) => [parent._id.toString(), parent] as const),
  );

  const result = new Map<
    string,
    {
      category: CategorySummary;
      parent: CategorySummary;
    }
  >();

  for (const leaf of leaves) {
    const parent = leaf.parentId
      ? parentById.get(leaf.parentId.toString())
      : undefined;
    if (!parent) continue;
    result.set(leaf._id.toString(), {
      category: toSummary(leaf),
      parent: toSummary(parent),
    });
  }

  return result;
}
