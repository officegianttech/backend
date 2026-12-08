import { Types } from "mongoose";
import { z } from "zod";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { MembershipModel } from "../../identity/models/membership.js";
import { UserModel } from "../../identity/models/user.js";
import {
  VENDOR_STATUSES,
  VendorModel,
  type VendorOnboardingStep,
  type VendorStatus,
} from "../models/vendor.js";

export const VENDOR_SORTS = [
  "name-asc",
  "name-desc",
  "joined-newest",
  "joined-oldest",
] as const;

export type VendorSort = (typeof VENDOR_SORTS)[number];

export type ListVendorsInput = PaginationInput & {
  status?: VendorStatus;
  sort?: VendorSort;
  q?: string;
  from?: Date;
  toExclusive?: Date;
};

export type PublicAdminVendor = {
  id: string;
  tradingName: string;
  email: string | null;
  phone: string | null;
  registrationNumber: string | null;
  status: VendorStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
};

type OwnerSummary = PublicAdminVendor["owner"];

const reviewVendorSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
  }),
  z.object({
    action: z.literal("request_changes"),
    note: z.string().trim().min(1, "Enter a note for the vendor"),
  }),
  z.object({
    action: z.literal("reject"),
    note: z.string().trim().min(1, "Enter a rejection reason"),
  }),
]);

function idParam(value: string) {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppError("Vendor not found", 404);
  }
  return value;
}

async function ownerMapForVendors(vendorIds: Types.ObjectId[]) {
  if (vendorIds.length === 0) {
    return new Map<string, OwnerSummary>();
  }

  const memberships = await MembershipModel.find({
    orgType: "vendor",
    orgId: { $in: vendorIds },
    role: "owner",
    status: "active",
    userId: { $ne: null },
  }).select("orgId userId");

  const userIds = [
    ...new Set(
      memberships.flatMap((membership) =>
        membership.userId ? [membership.userId.toString()] : [],
      ),
    ),
  ];

  const users = await UserModel.find({
    _id: { $in: userIds },
  }).select("_id firstName lastName email");

  const usersById = new Map(
    users.map((user) => [
      user.id,
      {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      } satisfies NonNullable<OwnerSummary>,
    ]),
  );

  const owners = new Map<string, OwnerSummary>();
  for (const membership of memberships) {
    if (!membership.userId) continue;
    const orgId = membership.orgId.toString();
    if (owners.has(orgId)) continue;
    owners.set(orgId, usersById.get(membership.userId.toString()) ?? null);
  }

  return owners;
}

function toPublicVendor(
  vendor: {
    id: string;
    tradingName: string;
    email?: string | null;
    phone?: string | null;
    registrationNumber?: string | null;
    status: VendorStatus;
    submittedAt?: Date | null;
    reviewedAt?: Date | null;
    reviewNote?: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  owner: OwnerSummary,
): PublicAdminVendor {
  return {
    id: vendor.id,
    tradingName: vendor.tradingName,
    email: vendor.email?.trim() || null,
    phone: vendor.phone?.trim() || null,
    registrationNumber: vendor.registrationNumber?.trim() || null,
    status: vendor.status,
    submittedAt: vendor.submittedAt
      ? new Date(vendor.submittedAt).toISOString()
      : null,
    reviewedAt: vendor.reviewedAt
      ? new Date(vendor.reviewedAt).toISOString()
      : null,
    reviewNote: vendor.reviewNote?.trim() || null,
    createdAt: vendor.createdAt.toISOString(),
    updatedAt: vendor.updatedAt.toISOString(),
    owner,
  };
}

async function getVendorOrThrow(vendorId: string) {
  const vendor = await VendorModel.findById(idParam(vendorId));
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }
  return vendor;
}

async function toPublicAdminVendor(
  vendor: InstanceType<typeof VendorModel>,
): Promise<PublicAdminVendor> {
  const owners = await ownerMapForVendors([vendor._id as Types.ObjectId]);
  return toPublicVendor(vendor, owners.get(vendor.id) ?? null);
}

function markReviewComplete(completedSteps: VendorOnboardingStep[]) {
  if (completedSteps.includes("review")) return completedSteps;
  return [...completedSteps, "review"];
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseUtcDayStart(raw: unknown): Date | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return null;
  }
  const [year, month, day] = raw.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(Date.UTC(year, month - 1, day));
}

function addUtcDays(date: Date, days: number) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days,
    ),
  );
}

function vendorSort(
  sort: VendorSort = "joined-newest",
): Record<string, 1 | -1> {
  switch (sort) {
    case "name-asc":
      return { tradingName: 1 };
    case "name-desc":
      return { tradingName: -1 };
    case "joined-oldest":
      return { createdAt: 1 };
    case "joined-newest":
    default:
      return { createdAt: -1 };
  }
}

function buildVendorListFilter(
  input: Pick<ListVendorsInput, "status" | "q" | "from" | "toExclusive">,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (input.status) filter.status = input.status;

  if (input.from || input.toExclusive) {
    filter.createdAt = {
      ...(input.from ? { $gte: input.from } : {}),
      ...(input.toExclusive ? { $lt: input.toExclusive } : {}),
    };
  }

  const term = input.q?.trim();
  if (term) {
    const pattern = escapeRegex(term);
    filter.$or = [
      { tradingName: { $regex: pattern, $options: "i" } },
      { email: { $regex: pattern, $options: "i" } },
      { phone: { $regex: pattern, $options: "i" } },
      { registrationNumber: { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

export function parseVendorListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;

  const status =
    statusValue &&
    (VENDOR_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as VendorStatus)
      : undefined;
  const sort =
    sortValue && (VENDOR_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as VendorSort)
      : undefined;

  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  const toExclusive = toDay ? addUtcDays(toDay, 1) : undefined;

  return {
    status,
    sort,
    q: searchValue?.trim() || undefined,
    from: from ?? undefined,
    toExclusive,
  };
}

export async function listVendors(
  input: ListVendorsInput,
): Promise<PaginatedResult<PublicAdminVendor>> {
  const filter = buildVendorListFilter(input);
  const [total, vendors] = await Promise.all([
    VendorModel.countDocuments(filter),
    VendorModel.find(filter)
      .sort(vendorSort(input.sort))
      .skip(input.skip)
      .limit(input.limit)
      .select(
        "tradingName email phone registrationNumber status submittedAt reviewedAt reviewNote createdAt updatedAt",
      ),
  ]);

  const owners = await ownerMapForVendors(
    vendors.map((vendor) => vendor._id as Types.ObjectId),
  );

  return paginatedResult(
    vendors.map((vendor) =>
      toPublicVendor(vendor, owners.get(vendor.id) ?? null),
    ),
    total,
    input.page,
    input.limit,
  );
}

export async function reviewVendor(
  vendorId: string,
  input: unknown,
  reviewedByStaffId: string,
): Promise<PublicAdminVendor> {
  const parsed = reviewVendorSchema.parse(input);
  const vendor = await getVendorOrThrow(vendorId);

  if (vendor.status !== "pending_review") {
    throw new AppError("Only pending reviews can be decided", 409);
  }

  const now = new Date();
  vendor.reviewedAt = now;
  vendor.reviewedBy = new Types.ObjectId(reviewedByStaffId);

  if (parsed.action === "approve") {
    vendor.status = "approved";
    vendor.set("reviewNote", undefined);
    vendor.set(
      "completedSteps",
      markReviewComplete(
        (vendor.completedSteps ?? []) as VendorOnboardingStep[],
      ),
    );
  } else if (parsed.action === "request_changes") {
    vendor.status = "action_required";
    vendor.reviewNote = parsed.note;
  } else {
    vendor.status = "rejected";
    vendor.reviewNote = parsed.note;
  }

  await vendor.save();
  return toPublicAdminVendor(vendor);
}

export async function suspendVendor(
  vendorId: string,
  reviewedByStaffId: string,
): Promise<PublicAdminVendor> {
  const vendor = await getVendorOrThrow(vendorId);

  if (vendor.status !== "approved") {
    throw new AppError("Only approved vendors can be suspended", 409);
  }

  vendor.status = "suspended";
  vendor.reviewedAt = new Date();
  vendor.reviewedBy = new Types.ObjectId(reviewedByStaffId);
  await vendor.save();

  return toPublicAdminVendor(vendor);
}

export async function reinstateVendor(
  vendorId: string,
  reviewedByStaffId: string,
): Promise<PublicAdminVendor> {
  const vendor = await getVendorOrThrow(vendorId);

  if (vendor.status !== "suspended") {
    throw new AppError("Only suspended vendors can be reinstated", 409);
  }

  vendor.status = "approved";
  vendor.reviewedAt = new Date();
  vendor.reviewedBy = new Types.ObjectId(reviewedByStaffId);
  await vendor.save();

  return toPublicAdminVendor(vendor);
}

export type VendorMetricsTrend = "up" | "down" | "flat";

export type VendorMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type VendorMetricsBucket = {
  count: number;
  changePercent: number;
  trend: VendorMetricsTrend;
  series: VendorMetricsSeriesPoint[];
};

export type AdminVendorMetrics = {
  all: VendorMetricsBucket;
  pendingReview: VendorMetricsBucket;
  approved: VendorMetricsBucket;
  suspended: VendorMetricsBucket;
};

const METRICS_SERIES_DAYS = 30;

function startOfUtcMonth(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function addUtcMonths(date: Date, months: number) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1),
  );
}

function toUtcDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function daysBetweenUtc(start: Date, endExclusive: Date) {
  return Math.max(
    1,
    Math.round((endExclusive.getTime() - start.getTime()) / 86_400_000),
  );
}

function emptySeries(seriesStart: Date, dayCount: number) {
  const series: VendorMetricsSeriesPoint[] = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    series.push({
      date: toUtcDateKey(addUtcDays(seriesStart, offset)),
      value: 0,
    });
  }
  return series;
}

function bumpSeriesValue(
  indexByDate: Map<string, number>,
  series: VendorMetricsSeriesPoint[],
  date: Date | null | undefined,
) {
  if (!date) return;
  const key = toUtcDateKey(new Date(date));
  const index = indexByDate.get(key);
  if (index == null) return;
  series[index]!.value += 1;
}

function resolveMetricsTrend(
  current: number,
  prior: number,
): Pick<VendorMetricsBucket, "changePercent" | "trend"> {
  if (current === prior) {
    return { changePercent: 0, trend: "flat" };
  }
  if (prior === 0) {
    return {
      changePercent: 100,
      trend: current > 0 ? "up" : "flat",
    };
  }

  const changePercent =
    Math.round(((current - prior) / prior) * 1000) / 10;
  return {
    changePercent,
    trend: changePercent > 0 ? "up" : changePercent < 0 ? "down" : "flat",
  };
}

function buildMetricsBucket(
  count: number,
  current: number,
  prior: number,
  series: VendorMetricsSeriesPoint[],
): VendorMetricsBucket {
  return {
    count,
    series,
    ...resolveMetricsTrend(current, prior),
  };
}

function facetCount(rows: Array<{ count: number }> | undefined) {
  return rows?.[0]?.count ?? 0;
}

function parseCreatedDateRange(query: Record<string, unknown>) {
  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  if (!from && !toDay) return null;

  const start = from ?? new Date(0);
  const endExclusive = toDay
    ? addUtcDays(toDay, 1)
    : addUtcDays(startOfUtcDay(new Date()), 1);
  if (endExclusive.getTime() <= start.getTime()) return null;

  return { start, endExclusive };
}

/**
 * Snapshot counts + MoM join activity + daily sparklines.
 * Totals are current portfolio state (optionally scoped by createdAt from/to).
 */
export async function getVendorMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminVendorMetrics> {
  const today = startOfUtcDay(new Date());
  const createdRange = parseCreatedDateRange(query);

  const currentStart =
    createdRange?.start ?? addUtcDays(today, -(METRICS_SERIES_DAYS - 1));
  const currentEndExclusive =
    createdRange?.endExclusive ?? addUtcDays(today, 1);
  const seriesDayCount = daysBetweenUtc(currentStart, currentEndExclusive);

  const thisMonthStart = startOfUtcMonth(today);
  const lastMonthStart = addUtcMonths(thisMonthStart, -1);
  const nextMonthStart = addUtcMonths(thisMonthStart, 1);

  const compareStart = createdRange
    ? addUtcDays(currentStart, -seriesDayCount)
    : lastMonthStart;
  const compareEndExclusive = createdRange ? currentStart : thisMonthStart;
  const activityStart = createdRange ? currentStart : thisMonthStart;
  const activityEndExclusive = createdRange
    ? currentEndExclusive
    : nextMonthStart;

  const snapshotMatch = createdRange
    ? {
        createdAt: {
          $gte: createdRange.start,
          $lt: createdRange.endExclusive,
        },
      }
    : {};

  const [result, seriesDocs] = await Promise.all([
    VendorModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      joinedCurrent: Array<{ count: number }>;
      joinedPrior: Array<{ count: number }>;
      pendingCurrent: Array<{ count: number }>;
      pendingPrior: Array<{ count: number }>;
      approvedCurrent: Array<{ count: number }>;
      approvedPrior: Array<{ count: number }>;
      suspendedCurrent: Array<{ count: number }>;
      suspendedPrior: Array<{ count: number }>;
    }>([
      {
        $facet: {
          byStatus: [
            ...(Object.keys(snapshotMatch).length > 0
              ? [{ $match: snapshotMatch }]
              : []),
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          joinedCurrent: [
            {
              $match: {
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          joinedPrior: [
            {
              $match: {
                createdAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          pendingCurrent: [
            {
              $match: {
                status: "pending_review",
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          pendingPrior: [
            {
              $match: {
                status: "pending_review",
                createdAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          approvedCurrent: [
            {
              $match: {
                status: "approved",
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          approvedPrior: [
            {
              $match: {
                status: "approved",
                createdAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          suspendedCurrent: [
            {
              $match: {
                status: "suspended",
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          suspendedPrior: [
            {
              $match: {
                status: "suspended",
                createdAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
        },
      },
    ]).then((rows) => rows[0]),
    VendorModel.find({
      createdAt: { $gte: currentStart, $lt: currentEndExclusive },
    })
      .select("status createdAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const pendingSeries = emptySeries(currentStart, seriesDayCount);
  const approvedSeries = emptySeries(currentStart, seriesDayCount);
  const suspendedSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.createdAt);
    if (doc.status === "pending_review") {
      bumpSeriesValue(indexByDate, pendingSeries, doc.createdAt);
    }
    if (doc.status === "approved") {
      bumpSeriesValue(indexByDate, approvedSeries, doc.createdAt);
    }
    if (doc.status === "suspended") {
      bumpSeriesValue(indexByDate, suspendedSeries, doc.createdAt);
    }
  }

  const byStatus: Record<string, number> = {};
  for (const row of result?.byStatus ?? []) {
    byStatus[row._id] = row.count;
  }

  const allCount = Object.values(byStatus).reduce(
    (sum, count) => sum + count,
    0,
  );

  return {
    all: buildMetricsBucket(
      allCount,
      facetCount(result?.joinedCurrent),
      facetCount(result?.joinedPrior),
      allSeries,
    ),
    pendingReview: buildMetricsBucket(
      byStatus.pending_review ?? 0,
      facetCount(result?.pendingCurrent),
      facetCount(result?.pendingPrior),
      pendingSeries,
    ),
    approved: buildMetricsBucket(
      byStatus.approved ?? 0,
      facetCount(result?.approvedCurrent),
      facetCount(result?.approvedPrior),
      approvedSeries,
    ),
    suspended: buildMetricsBucket(
      byStatus.suspended ?? 0,
      facetCount(result?.suspendedCurrent),
      facetCount(result?.suspendedPrior),
      suspendedSeries,
    ),
  };
}
