import { connectDatabase } from "../shared/config/db.js";
import { migrateInvoiceStatuses } from "../modules/procurement/services/migrate-invoice-statuses.js";

async function main() {
  await connectDatabase();
  const result = await migrateInvoiceStatuses();
  console.log(
    `Invoice status migration: matched ${result.matched}, updated ${result.updated}.`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error("Invoice status migration failed:", error);
  process.exit(1);
});
