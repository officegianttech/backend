import { connectDatabase } from "../shared/config/db.js";
import { migrateProductStatuses } from "../modules/catalog/services/migrate-product-statuses.js";

async function main() {
  await connectDatabase();
  const result = await migrateProductStatuses();
  console.log(`Migrated ${result.updated} product(s) to single status.`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Product status migration failed:", error);
  process.exit(1);
});
