import { Schema, model, type InferSchemaType, type Types } from "mongoose";

export const AUDIT_ACTOR_TYPES = ["user", "system"] as const;
export const AUDIT_VISIBILITIES = ["internal", "restricted"] as const;

const auditChangeSchema = new Schema(
  {
    field: {
      type: String,
      required: true,
      trim: true,
    },
    from: {
      type: Schema.Types.Mixed,
      default: null,
    },
    to: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  { _id: false },
);

const auditEventSchema = new Schema(
  {
    corporateId: {
      type: Schema.Types.ObjectId,
      ref: "Corporate",
      required: true,
      index: true,
    },
    module: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    actorType: {
      type: String,
      enum: AUDIT_ACTOR_TYPES,
      required: true,
      default: "user",
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    resourceId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    resourceDisplayName: {
      type: String,
      trim: true,
      default: "",
    },
    changes: {
      type: [auditChangeSchema],
      default: [],
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    visibility: {
      type: String,
      enum: AUDIT_VISIBILITIES,
      required: true,
      default: "internal",
    },
    occurredAt: {
      type: Date,
      required: true,
      default: () => new Date(),
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

auditEventSchema.index({
  corporateId: 1,
  resourceType: 1,
  resourceId: 1,
  occurredAt: -1,
});
auditEventSchema.index({
  corporateId: 1,
  actorId: 1,
  occurredAt: -1,
});
auditEventSchema.index({
  corporateId: 1,
  module: 1,
  action: 1,
  occurredAt: -1,
});

export type AuditEventChange = InferSchemaType<typeof auditChangeSchema>;
export type AuditEvent = InferSchemaType<typeof auditEventSchema> & {
  _id: Types.ObjectId;
};
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];
export type AuditVisibility = (typeof AUDIT_VISIBILITIES)[number];

export const AuditEventModel = model("AuditEvent", auditEventSchema);
