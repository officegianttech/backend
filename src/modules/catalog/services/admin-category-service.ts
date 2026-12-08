import { Types } from "mongoose";
import { z } from "zod";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  CATEGORY_LEVELS,
  CATEGORY_STATUSES,
  CategoryModel,
  type CategoryLevel,
  type CategoryStatus,
} from "../models/category.js";

const updateCategoryStatusSchema = z.object({
  status: z.enum(CATEGORY_STATUSES),
});

export const CATEGORY_SORTS = [
  "tree",
  "name-asc",
  "name-desc",
  "updated-newest",
  "updated-oldest",
] as const;

export type CategorySort = (typeof CATEGORY_SORTS)[number];

export type PublicAdminCategory = {
  id: string;
  name: string;
  slug: string;
  level: CategoryLevel;
  status: CategoryStatus;
  sortOrder: number;
  parentId: string | null;
  parentName: string | null;
  childCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ListAdminCategoriesInput = PaginationInput & {
  status?: CategoryStatus;
  level?: CategoryLevel;
  sort?: CategorySort;
  q?: string;
  from?: Date;
  toExclusive?: Date;
};

function toPublic(
  category: {
    id: string;
    name: string;
    slug: string;
    level: number;
    status: CategoryStatus;
    sortOrder: number;
    parentId?: { toString(): string } | null;
    createdAt: Date;
    updatedAt: Date;
  },
  parentName: string | null,
  childCount: number,
): PublicAdminCategory {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    level: category.level as CategoryLevel,
    status: category.status,
    sortOrder: category.sortOrder,
    parentId: category.parentId?.toString() ?? null,
    parentName,
    childCount,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

function buildTreeOrdered(
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    level: number;
    status: CategoryStatus;
    sortOrder: number;
    parentId?: { toString(): string } | null;
    createdAt: Date;
    updatedAt: Date;
  }>,
): PublicAdminCategory[] {
  const byId = new Map(
    categories.map((category) => [category.id, category] as const),
  );

  const childCountByParent = new Map<string, number>();
  for (const category of categories) {
    if (!category.parentId) continue;
    const parentKey = category.parentId.toString();
    childCountByParent.set(
      parentKey,
      (childCountByParent.get(parentKey) ?? 0) + 1,
    );
  }

  const groups = categories.filter((category) => category.level === 1);
  const children = categories.filter((category) => category.level === 2);

  const childrenByParent = new Map<string, typeof children>();
  for (const child of children) {
    if (!child.parentId) continue;
    const parentKey = child.parentId.toString();
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(child);
    childrenByParent.set(parentKey, list);
  }

  const ordered: PublicAdminCategory[] = [];

  for (const group of groups) {
    ordered.push(
      toPublic(group, null, childCountByParent.get(group.id) ?? 0),
    );

    for (const child of childrenByParent.get(group.id) ?? []) {
      const parent = byId.get(child.parentId?.toString() ?? "");
      ordered.push(toPublic(child, parent?.name ?? null, 0));
    }
  }

  const listedIds = new Set(ordered.map((item) => item.id));
  for (const child of children) {
    if (listedIds.has(child.id)) continue;
    const parent = child.parentId
      ? byId.get(child.parentId.toString())
      : undefined;
    ordered.push(toPublic(child, parent?.name ?? null, 0));
  }

  return ordered;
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

function buildCategoryListFilter(
  input: Pick<
    ListAdminCategoriesInput,
    "status" | "level" | "q" | "from" | "toExclusive"
  >,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (input.status) filter.status = input.status;
  if (input.level) filter.level = input.level;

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
      { name: { $regex: pattern, $options: "i" } },
      { slug: { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

export function parseCategoryListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const levelRaw = typeof query.level === "string" ? Number(query.level) : NaN;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;

  const status =
    statusValue &&
    (CATEGORY_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as CategoryStatus)
      : undefined;
  const level =
    (CATEGORY_LEVELS as readonly number[]).includes(levelRaw)
      ? (levelRaw as CategoryLevel)
      : undefined;
  const sort =
    sortValue && (CATEGORY_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as CategorySort)
      : undefined;

  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  const toExclusive = toDay ? addUtcDays(toDay, 1) : undefined;

  return {
    status,
    level,
    sort,
    q: searchValue?.trim() || undefined,
    from: from ?? undefined,
    toExclusive,
  };
}

export async function listAdminCategories(
  input: ListAdminCategoriesInput,
): Promise<PaginatedResult<PublicAdminCategory>> {
  const filter = buildCategoryListFilter(input);
  const sort = input.sort ?? "tree";

  if (sort === "tree") {
    // Taxonomy order needs the full set to nest groups → children, then page.
    const categories = await CategoryModel.find(filter)
      .sort({ level: 1, sortOrder: 1, name: 1 })
      .select("name slug level status sortOrder parentId createdAt updatedAt");

    const ordered = buildTreeOrdered(categories);
    const total = ordered.length;
    const items = ordered.slice(input.skip, input.skip + input.limit);
    return paginatedResult(items, total, input.page, input.limit);
  }

  const mongoSort: Record<string, 1 | -1> =
    sort === "name-asc"
      ? { name: 1 }
      : sort === "name-desc"
        ? { name: -1 }
        : sort === "updated-oldest"
          ? { updatedAt: 1 }
          : { updatedAt: -1 };

  const [total, pageCategories, allForCounts] = await Promise.all([
    CategoryModel.countDocuments(filter),
    CategoryModel.find(filter)
      .sort(mongoSort)
      .skip(input.skip)
      .limit(input.limit)
      .select("name slug level status sortOrder parentId createdAt updatedAt"),
    CategoryModel.find().select("_id parentId"),
  ]);

  const childCountByParent = new Map<string, number>();
  for (const category of allForCounts) {
    if (!category.parentId) continue;
    const parentKey = category.parentId.toString();
    childCountByParent.set(
      parentKey,
      (childCountByParent.get(parentKey) ?? 0) + 1,
    );
  }

  const parentIds = [
    ...new Set(
      pageCategories
        .map((category) => category.parentId?.toString())
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const parents = parentIds.length
    ? await CategoryModel.find({ _id: { $in: parentIds } }).select("name")
    : [];
  const parentNameById = new Map(
    parents.map((parent) => [parent.id, parent.name] as const),
  );

  const items = pageCategories.map((category) =>
    toPublic(
      category,
      category.parentId
        ? (parentNameById.get(category.parentId.toString()) ?? null)
        : null,
      childCountByParent.get(category.id) ?? 0,
    ),
  );

  return paginatedResult(items, total, input.page, input.limit);
}

async function toPublicAdminCategory(
  category: InstanceType<typeof CategoryModel>,
): Promise<PublicAdminCategory> {
  const [parent, childCount] = await Promise.all([
    category.parentId
      ? CategoryModel.findById(category.parentId).select("name")
      : null,
    CategoryModel.countDocuments({ parentId: category._id }),
  ]);

  return toPublic(category, parent?.name ?? null, childCount);
}

export async function updateCategoryStatus(
  categoryId: string,
  input: unknown,
): Promise<PublicAdminCategory> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError("Category not found", 404);
  }

  const { status } = updateCategoryStatusSchema.parse(input);
  const category = await CategoryModel.findById(categoryId);
  if (!category) {
    throw new AppError("Category not found", 404);
  }

  if (category.status === status) {
    return toPublicAdminCategory(category);
  }

  category.status = status;
  await category.save();

  // Keep group children in sync when deactivating / reactivating a parent.
  if (category.level === 1) {
    await CategoryModel.updateMany(
      { parentId: category._id },
      { $set: { status } },
    );
  }

  return toPublicAdminCategory(category);
}

export type CategoryMetricsTrend = "up" | "down" | "flat";

export type CategoryMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type CategoryMetricsBucket = {
  count: number;
  changePercent: number;
  trend: CategoryMetricsTrend;
  series: CategoryMetricsSeriesPoint[];
};

export type AdminCategoryMetrics = {
  all: CategoryMetricsBucket;
  active: CategoryMetricsBucket;
  inactive: CategoryMetricsBucket;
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
  const series: CategoryMetricsSeriesPoint[] = [];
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
  series: CategoryMetricsSeriesPoint[],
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
): Pick<CategoryMetricsBucket, "changePercent" | "trend"> {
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
  series: CategoryMetricsSeriesPoint[],
): CategoryMetricsBucket {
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
 * Snapshot counts + MoM create activity + daily sparklines.
 * Totals are current taxonomy state (optionally scoped by createdAt from/to).
 * `inactive` maps from status `archived`.
 */
export async function getCategoryMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminCategoryMetrics> {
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
    CategoryModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      createdCurrent: Array<{ count: number }>;
      createdPrior: Array<{ count: number }>;
      activeCurrent: Array<{ count: number }>;
      activePrior: Array<{ count: number }>;
      inactiveCurrent: Array<{ count: number }>;
      inactivePrior: Array<{ count: number }>;
    }>([
      {
        $facet: {
          byStatus: [
            ...(Object.keys(snapshotMatch).length > 0
              ? [{ $match: snapshotMatch }]
              : []),
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          createdCurrent: [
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
          createdPrior: [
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
          inactiveCurrent: [
            {
              $match: {
                status: "archived",
                createdAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          inactivePrior: [
            {
              $match: {
                status: "archived",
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
    CategoryModel.find({
      createdAt: { $gte: currentStart, $lt: currentEndExclusive },
    })
      .select("status createdAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const activeSeries = emptySeries(currentStart, seriesDayCount);
  const inactiveSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.createdAt);
    if (doc.status === "active") {
      bumpSeriesValue(indexByDate, activeSeries, doc.createdAt);
    }
    if (doc.status === "archived") {
      bumpSeriesValue(indexByDate, inactiveSeries, doc.createdAt);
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
      facetCount(result?.createdCurrent),
      facetCount(result?.createdPrior),
      allSeries,
    ),
    active: buildMetricsBucket(
      byStatus.active ?? 0,
      facetCount(result?.activeCurrent),
      facetCount(result?.activePrior),
      activeSeries,
    ),
    inactive: buildMetricsBucket(
      byStatus.archived ?? 0,
      facetCount(result?.inactiveCurrent),
      facetCount(result?.inactivePrior),
      inactiveSeries,
    ),
  };
}
