import { Types } from "mongoose";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { UserModel } from "../../identity/models/user.js";
import {
  CORPORATE_STATUSES,
  CorporateModel,
  type CorporateStatus,
} from "../models/corporate.js";

export const CORPORATE_SORTS = [
  "name-asc",
  "name-desc",
  "joined-newest",
  "joined-oldest",
] as const;

export type CorporateSort = (typeof CORPORATE_SORTS)[number];

export const CORPORATE_ONBOARDING_FILTERS = [
  "complete",
  "incomplete",
] as const;

export type CorporateOnboardingFilter =
  (typeof CORPORATE_ONBOARDING_FILTERS)[number];

export type ListCorporatesInput = PaginationInput & {
  status?: CorporateStatus;
  sort?: CorporateSort;
  q?: string;
  onboarding?: CorporateOnboardingFilter;
  from?: Date;
  toExclusive?: Date;
};

export type PublicAdminCorporate = {
  id: string;
  businessName: string;
  cacNumber: string;
  taxId: string;
  email: string | null;
  phone: string | null;
  addressLine1: string;
  city: string;
  state: string;
  status: CorporateStatus;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
};

type OwnerSummary = PublicAdminCorporate["owner"];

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

function corporateSort(
  sort: CorporateSort = "joined-newest",
): Record<string, 1 | -1> {
  switch (sort) {
    case "name-asc":
      return { businessName: 1 };
    case "name-desc":
      return { businessName: -1 };
    case "joined-oldest":
      return { createdAt: 1 };
    case "joined-newest":
    default:
      return { createdAt: -1 };
  }
}

function buildCorporateListFilter(
  input: Pick<
    ListCorporatesInput,
    "status" | "q" | "onboarding" | "from" | "toExclusive"
  >,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (input.status) filter.status = input.status;

  if (input.onboarding === "complete") {
    filter.onboardingCompletedAt = { $ne: null };
  } else if (input.onboarding === "incomplete") {
    filter.onboardingCompletedAt = null;
  }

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
      { businessName: { $regex: pattern, $options: "i" } },
      { cacNumber: { $regex: pattern, $options: "i" } },
      { email: { $regex: pattern, $options: "i" } },
      { phone: { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

export function parseCorporateListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const onboardingValue =
    typeof query.onboarding === "string" ? query.onboarding : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;

  const status =
    statusValue &&
    (CORPORATE_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as CorporateStatus)
      : undefined;

  const sort =
    sortValue && (CORPORATE_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as CorporateSort)
      : undefined;

  const onboarding =
    onboardingValue &&
    (CORPORATE_ONBOARDING_FILTERS as readonly string[]).includes(
      onboardingValue,
    )
      ? (onboardingValue as CorporateOnboardingFilter)
      : undefined;

  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  const toExclusive = toDay ? addUtcDays(toDay, 1) : undefined;

  return {
    status,
    sort,
    onboarding,
    q: searchValue?.trim() || undefined,
    from: from ?? undefined,
    toExclusive,
  };
}

async function ownerMapForCorporates(ownerUserIds: Array<Types.ObjectId | null>) {
  const ids = [
    ...new Set(
      ownerUserIds
        .filter((id): id is Types.ObjectId => Boolean(id))
        .map((id) => id.toString()),
    ),
  ];

  if (ids.length === 0) {
    return new Map<string, OwnerSummary>();
  }

  const users = await UserModel.find({ _id: { $in: ids } }).select(
    "_id firstName lastName email",
  );

  return new Map(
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
}

function toPublicCorporate(
  corporate: {
    id: string;
    businessName: string;
    cacNumber: string;
    taxId?: string | null;
    email?: string | null;
    phone?: string | null;
    addressLine1?: string | null;
    city?: string | null;
    state?: string | null;
    status: CorporateStatus;
    onboardingCompletedAt?: Date | null;
    ownerUserId?: Types.ObjectId | null;
    createdAt: Date;
    updatedAt: Date;
  },
  owner: OwnerSummary,
): PublicAdminCorporate {
  return {
    id: corporate.id,
    businessName: corporate.businessName,
    cacNumber: corporate.cacNumber,
    taxId: corporate.taxId?.trim() || "",
    email: corporate.email?.trim() || null,
    phone: corporate.phone?.trim() || null,
    addressLine1: corporate.addressLine1?.trim() || "",
    city: corporate.city?.trim() || "",
    state: corporate.state?.trim() || "",
    status: corporate.status,
    onboardingCompletedAt: corporate.onboardingCompletedAt
      ? new Date(corporate.onboardingCompletedAt).toISOString()
      : null,
    createdAt: corporate.createdAt.toISOString(),
    updatedAt: corporate.updatedAt.toISOString(),
    owner,
  };
}

export async function listCorporates(
  input: ListCorporatesInput,
): Promise<PaginatedResult<PublicAdminCorporate>> {
  const filter = buildCorporateListFilter(input);

  const [total, corporates] = await Promise.all([
    CorporateModel.countDocuments(filter),
    CorporateModel.find(filter)
      .sort(corporateSort(input.sort))
      .skip(input.skip)
      .limit(input.limit)
      .select(
        "businessName cacNumber taxId email phone addressLine1 city state status onboardingCompletedAt ownerUserId createdAt updatedAt",
      ),
  ]);

  const owners = await ownerMapForCorporates(
    corporates.map((corporate) => corporate.ownerUserId ?? null),
  );

  return paginatedResult(
    corporates.map((corporate) =>
      toPublicCorporate(
        corporate,
        corporate.ownerUserId
          ? (owners.get(corporate.ownerUserId.toString()) ?? null)
          : null,
      ),
    ),
    total,
    input.page,
    input.limit,
  );
}

const CORPORATE_PUBLIC_SELECT =
  "businessName cacNumber taxId email phone addressLine1 city state status onboardingCompletedAt ownerUserId createdAt updatedAt";

async function getCorporateOrThrow(corporateId: string) {
  if (!Types.ObjectId.isValid(corporateId)) {
    throw new AppError("Corporate not found", 404);
  }

  const corporate = await CorporateModel.findById(corporateId).select(
    CORPORATE_PUBLIC_SELECT,
  );
  if (!corporate) {
    throw new AppError("Corporate not found", 404);
  }

  return corporate;
}

async function toPublicCorporateWithOwner(
  corporate: Awaited<ReturnType<typeof getCorporateOrThrow>>,
): Promise<PublicAdminCorporate> {
  const owners = await ownerMapForCorporates([corporate.ownerUserId ?? null]);
  return toPublicCorporate(
    corporate,
    corporate.ownerUserId
      ? (owners.get(corporate.ownerUserId.toString()) ?? null)
      : null,
  );
}

export async function getCorporate(
  corporateId: string,
): Promise<PublicAdminCorporate> {
  const corporate = await getCorporateOrThrow(corporateId);
  return toPublicCorporateWithOwner(corporate);
}

export async function suspendCorporate(
  corporateId: string,
): Promise<PublicAdminCorporate> {
  const corporate = await getCorporateOrThrow(corporateId);

  if (corporate.status !== "active") {
    throw new AppError("Only active corporates can be suspended", 409);
  }

  corporate.status = "suspended";
  await corporate.save();

  return toPublicCorporateWithOwner(corporate);
}

export async function reinstateCorporate(
  corporateId: string,
): Promise<PublicAdminCorporate> {
  const corporate = await getCorporateOrThrow(corporateId);

  if (corporate.status !== "suspended") {
    throw new AppError("Only suspended corporates can be reinstated", 409);
  }

  corporate.status = "active";
  await corporate.save();

  return toPublicCorporateWithOwner(corporate);
}

export type CorporateMetricsTrend = "up" | "down" | "flat";

export type CorporateMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type CorporateMetricsBucket = {
  count: number;
  /** Signed % change in period activity (current window vs prior). */
  changePercent: number;
  trend: CorporateMetricsTrend;
  /** Daily join activity for the selected/default series window. */
  series: CorporateMetricsSeriesPoint[];
};

export type AdminCorporateMetrics = {
  all: CorporateMetricsBucket;
  active: CorporateMetricsBucket;
  suspended: CorporateMetricsBucket;
  onboardingIncomplete: CorporateMetricsBucket;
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
  const series: CorporateMetricsSeriesPoint[] = [];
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
  series: CorporateMetricsSeriesPoint[],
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
): Pick<CorporateMetricsBucket, "changePercent" | "trend"> {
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
  series: CorporateMetricsSeriesPoint[],
): CorporateMetricsBucket {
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
  const endExclusive = toDay ? addUtcDays(toDay, 1) : addUtcDays(startOfUtcDay(new Date()), 1);
  if (endExclusive.getTime() <= start.getTime()) return null;

  return { start, endExclusive };
}

/**
 * Snapshot counts + MoM join activity + daily sparklines.
 * Totals are current portfolio state (optionally scoped by createdAt from/to).
 * Trends compare joins in the current window vs an equal prior window
 * (calendar this-month vs last-month when no date filter).
 */
export async function getCorporateMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminCorporateMetrics> {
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
    CorporateModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      incomplete: Array<{ count: number }>;
      joinedCurrent: Array<{ count: number }>;
      joinedPrior: Array<{ count: number }>;
      activeCurrent: Array<{ count: number }>;
      activePrior: Array<{ count: number }>;
      suspendedCurrent: Array<{ count: number }>;
      suspendedPrior: Array<{ count: number }>;
      incompleteCurrent: Array<{ count: number }>;
      incompletePrior: Array<{ count: number }>;
    }>([
      {
        $facet: {
          byStatus: [
            ...(Object.keys(snapshotMatch).length > 0
              ? [{ $match: snapshotMatch }]
              : []),
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          incomplete: [
            {
              $match: {
                ...snapshotMatch,
                onboardingCompletedAt: null,
              },
            },
            { $count: "count" },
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
          activeCurrent: [
            {
              $match: {
                status: "active",
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          activePrior: [
            {
              $match: {
                status: "active",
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
          incompleteCurrent: [
            {
              $match: {
                onboardingCompletedAt: null,
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          incompletePrior: [
            {
              $match: {
                onboardingCompletedAt: null,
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
    CorporateModel.find({
      createdAt: { $gte: currentStart, $lt: currentEndExclusive },
    })
      .select("status onboardingCompletedAt createdAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const activeSeries = emptySeries(currentStart, seriesDayCount);
  const suspendedSeries = emptySeries(currentStart, seriesDayCount);
  const incompleteSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.createdAt);
    if (doc.status === "active") {
      bumpSeriesValue(indexByDate, activeSeries, doc.createdAt);
    }
    if (doc.status === "suspended") {
      bumpSeriesValue(indexByDate, suspendedSeries, doc.createdAt);
    }
    if (doc.onboardingCompletedAt == null) {
      bumpSeriesValue(indexByDate, incompleteSeries, doc.createdAt);
    }
  }

  const byStatus: Record<string, number> = {};
  for (const row of result?.byStatus ?? []) {
    byStatus[row._id] = row.count;
  }

  const activeCount = byStatus.active ?? 0;
  const suspendedCount = byStatus.suspended ?? 0;

  return {
    all: buildMetricsBucket(
      activeCount + suspendedCount,
      facetCount(result?.joinedCurrent),
      facetCount(result?.joinedPrior),
      allSeries,
    ),
    active: buildMetricsBucket(
      activeCount,
      facetCount(result?.activeCurrent),
      facetCount(result?.activePrior),
      activeSeries,
    ),
    suspended: buildMetricsBucket(
      suspendedCount,
      facetCount(result?.suspendedCurrent),
      facetCount(result?.suspendedPrior),
      suspendedSeries,
    ),
    onboardingIncomplete: buildMetricsBucket(
      facetCount(result?.incomplete),
      facetCount(result?.incompleteCurrent),
      facetCount(result?.incompletePrior),
      incompleteSeries,
    ),
  };
}
