import { connectDatabase } from "../shared/config/db.js";
import { seedCategories } from "../modules/catalog/services/category-seed.js";

async function main() {
  await connectDatabase();
  const result = await seedCategories();
  console.log(
    `Seeded categories: ${result.groupsUpserted} L1, ${result.childrenUpserted} L2`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error("Category seed failed:", error);
  process.exit(1);
});
