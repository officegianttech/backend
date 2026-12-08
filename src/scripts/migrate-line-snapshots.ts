import { connectDatabase } from "../shared/config/db.js";
import { migrateLineSnapshots } from "../modules/procurement/services/migrate-line-snapshots.js";

async function main() {
  await connectDatabase();
  const result = await migrateLineSnapshots();
  console.log(
    [
      `Requisitions updated: ${result.requisitionsUpdated}`,
      `Requisition lines backfilled: ${result.requisitionLinesUpdated}`,
      `Fulfillments updated: ${result.fulfillmentsUpdated}`,
      `Fulfillment lines backfilled: ${result.fulfillmentLinesUpdated}`,
    ].join("\n"),
  );
  process.exit(0);
}

main().catch((error) => {
  console.error("Line snapshot migration failed:", error);
  process.exit(1);
});
