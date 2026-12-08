import { Schema, model, type InferSchemaType } from "mongoose";

export const ORGANIZATION_TYPES = ["vendor", "corporate"] as const;
export const MEMBERSHIP_ROLES = ["owner", "admin", "member"] as const;
export const MEMBERSHIP_STATUSES = ["active", "invited", "revoked"] as const;

const membershipSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function requiredUserId(this: { status?: string }) {
        return this.status !== "invited";
      },
      default: null,
    },
    orgType: {
      type: String,
      enum: ORGANIZATION_TYPES,
      required: true,
    },
    orgId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    /** Legacy / vendor membership role. Prefer roleId for corporates. */
    role: {
      type: String,
      enum: MEMBERSHIP_ROLES,
      required: function requiredRole(this: { orgType?: string }) {
        return this.orgType === "vendor";
      },
    },
    /** Corporate workspace role. */
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "CorporateRole",
      required: function requiredRoleId(this: { orgType?: string }) {
        return this.orgType === "corporate";
      },
    },
    status: {
      type: String,
      enum: MEMBERSHIP_STATUSES,
      required: true,
      default: "active",
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    firstName: {
      type: String,
      trim: true,
      default: null,
    },
    lastName: {
      type: String,
      trim: true,
      default: null,
    },
    invitedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    inviteTokenHash: {
      type: String,
      default: null,
      index: true,
    },
    inviteExpiresAt: {
      type: Date,
      default: null,
    },
    inviteSentAt: {
      type: Date,
      default: null,
    },
    inviteAcceptedAt: {
      type: Date,
      default: null,
    },
    welcomeDismissedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

membershipSchema.index(
  { userId: 1, orgType: 1, orgId: 1 },
  {
    unique: true,
    partialFilterExpression: { userId: { $type: "objectId" } },
  },
);
membershipSchema.index(
  { orgType: 1, orgId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "invited",
      email: { $type: "string" },
    },
  },
);
membershipSchema.index({ orgType: 1, orgId: 1, status: 1 });
membershipSchema.index({ roleId: 1 });

export type Membership = InferSchemaType<typeof membershipSchema>;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MembershipModel = model("Membership", membershipSchema);
