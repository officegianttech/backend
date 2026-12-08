import { Types } from "mongoose";
import {
  AuditEventModel,
  type AuditActorType,
  type AuditVisibility,
} from "../models/audit-event.js";

export type RecordAuditEventInput = {
  corporateId: Types.ObjectId | string;
  module: string;
  action: string;
  actor: {
    type: AuditActorType;
    id?: Types.ObjectId | string | null;
  };
  resource: {
    type: string;
    id: Types.ObjectId | string;
    displayName?: string;
  };
  changes?: Array<{
    field: string;
    from?: unknown;
    to?: unknown;
  }>;
  metadata?: Record<string, unknown>;
  visibility?: AuditVisibility;
  occurredAt?: Date;
};

/**
 * Append-only audit write. Failures are logged and swallowed so product
 * mutations are not blocked by the audit pipeline.
 */
export async function recordAuditEvent(
  input: RecordAuditEventInput,
): Promise<void> {
  try {
    const actorId =
      input.actor.type === "user" &&
      input.actor.id &&
      Types.ObjectId.isValid(String(input.actor.id))
        ? new Types.ObjectId(String(input.actor.id))
        : null;

    await AuditEventModel.create({
      corporateId: new Types.ObjectId(String(input.corporateId)),
      module: input.module.trim(),
      action: input.action.trim(),
      actorType: input.actor.type,
      actorId,
      resourceType: input.resource.type.trim(),
      resourceId: new Types.ObjectId(String(input.resource.id)),
      resourceDisplayName: input.resource.displayName?.trim() || "",
      changes: (input.changes ?? []).map((change) => ({
        field: change.field,
        from: change.from ?? null,
        to: change.to ?? null,
      })),
      metadata: input.metadata ?? {},
      visibility: input.visibility ?? "internal",
      occurredAt: input.occurredAt ?? new Date(),
    });
  } catch (error) {
    console.error("[audit] failed to record event", {
      module: input.module,
      action: input.action,
      resourceType: input.resource.type,
      resourceId: String(input.resource.id),
      error,
    });
  }
}

export async function listResourceAuditEvents(input: {
  corporateId: Types.ObjectId | string;
  resourceType: string;
  resourceId: string;
  limit?: number;
}) {
  if (!Types.ObjectId.isValid(input.resourceId)) {
    return [];
  }

  const limit = Math.min(Math.max(input.limit ?? 100, 1), 200);

  return AuditEventModel.find({
    corporateId: input.corporateId,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    visibility: "internal",
  })
    .sort({ occurredAt: -1 })
    .limit(limit);
}
