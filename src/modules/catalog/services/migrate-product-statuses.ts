import { Types } from "mongoose";
import { ProductModel } from "../models/product.js";

type LegacyDoc = {
  _id: Types.ObjectId;
  status?: string;
  reviewStatus?: string;
};

const NEW_STATUSES = new Set([
  "inactive",
  "pending_review",
  "active",
  "rejected",
]);

function mapLegacyStatus(doc: LegacyDoc): string {
  if (doc.reviewStatus === "pending_review") return "pending_review";
  if (doc.reviewStatus === "rejected") return "rejected";
  if (doc.reviewStatus === "approved") {
    return doc.status === "inactive" ? "inactive" : "active";
  }
  if (doc.status === "active") return "active";
  return "inactive";
}

/**
 * One-shot migration from dual status+reviewStatus → single status.
 * Safe to run repeatedly.
 */
export async function migrateProductStatuses() {
  const collection = ProductModel.collection;
  const cursor = collection.find({});
  let updated = 0;

  while (await cursor.hasNext()) {
    const doc = (await cursor.next()) as LegacyDoc | null;
    if (!doc) continue;

    const alreadyMigrated =
      doc.status != null &&
      NEW_STATUSES.has(doc.status) &&
      doc.reviewStatus === undefined;

    if (alreadyMigrated) continue;

    await collection.updateOne(
      { _id: doc._id },
      {
        $set: { status: mapLegacyStatus(doc) },
        $unset: { reviewStatus: "" },
      },
    );
    updated += 1;
  }

  try {
    await collection.dropIndex("vendorId_1_reviewStatus_1");
  } catch {
    // Index may not exist.
  }

  return { updated };
}
