import { createApp } from "./app.js";
import { migrateProductStatuses } from "./modules/catalog/services/migrate-product-statuses.js";
import { connectDatabase } from "./shared/config/db.js";
import { env } from "./shared/config/env.js";

async function bootstrap() {
  await connectDatabase();
  const migration = await migrateProductStatuses();
  if (migration.updated > 0) {
    console.log(`Migrated ${migration.updated} product(s) to single status`);
  }
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`Office Giant API listening on http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
