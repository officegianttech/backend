import { CATEGORY_TREE } from "../data/category-tree.js";
import { CategoryModel } from "../models/category.js";

export type CategorySeedResult = {
  groupsUpserted: number;
  childrenUpserted: number;
};

export async function seedCategories(): Promise<CategorySeedResult> {
  let groupsUpserted = 0;
  let childrenUpserted = 0;

  for (const [groupIndex, group] of CATEGORY_TREE.entries()) {
    const parent = await CategoryModel.findOneAndUpdate(
      { slug: group.slug },
      {
        $set: {
          name: group.name,
          parentId: null,
          level: 1,
          sortOrder: groupIndex,
          status: "active",
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );

    if (!parent) {
      throw new Error(`Failed to upsert category group ${group.slug}`);
    }

    groupsUpserted += 1;

    for (const [childIndex, child] of group.children.entries()) {
      await CategoryModel.findOneAndUpdate(
        { slug: child.slug },
        {
          $set: {
            name: child.name,
            parentId: parent._id,
            level: 2,
            sortOrder: childIndex,
            status: "active",
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      );
      childrenUpserted += 1;
    }
  }

  return { groupsUpserted, childrenUpserted };
}
