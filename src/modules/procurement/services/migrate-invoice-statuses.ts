import { InvoiceModel } from "../models/invoice.js";

const LEGACY_UNPAID = ["issued", "due", "overdue"] as const;

/**
 * One-shot migration: issued | due | overdue → unpaid.
 * paid and cancelled are left unchanged. Safe to run repeatedly.
 */
export async function migrateInvoiceStatuses() {
  const result = await InvoiceModel.collection.updateMany(
    { status: { $in: [...LEGACY_UNPAID] } },
    { $set: { status: "unpaid" } },
  );

  return {
    matched: result.matchedCount,
    updated: result.modifiedCount,
  };
}
