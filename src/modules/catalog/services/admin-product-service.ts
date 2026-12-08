import { Types } from "mongoose";
import { z } from "zod";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import {
  PRODUCT_REJECT_REASON_LABELS,
  PRODUCT_REJECT_REASONS,
  PRODUCT_STATUSES,
  ProductModel,
  type ProductRejectReason,
  type ProductStatus,
} from "../models/product.js";
import { getCategorySummaries } from "./category-service.js";
import { sendProductListingRejectedEmail } from "./product-review-mail.js";

export const PRODUCT_SORTS = [
  "updated-newest",
  "updated-oldest",
  "name-asc",
  "name-desc",
  "price-high",
  "price-low",
] as const;

export type ProductSort = (typeof PRODUCT_SORTS)[number];

export type PublicAdminProduct = {
  id: string;
  name: string;
  brand: string;
  sku: string;
  images: string[];
  unitPrice: number;
  stock: number;
  status: ProductStatus;
  reviewReason: ProductRejectReason | null;
  reviewReasonLabel: string | null;
  reviewNote: string | null;
  vendor: {
    id: string;
    tradingName: string;
  } | null;
  category: {
    id: string;
    name: string;
    parentName: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type ListAdminProductsInput = PaginationInput & {
  status?: ProductStatus;
  sort?: ProductSort;
  q?: string;
  from?: Date;
  toExclusive?: Date;
};

const reviewProductSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
  }),
  z
    .object({
      action: z.literal("reject"),
      reason: z.enum(PRODUCT_REJECT_REASONS),
      note: z.string().trim().optional(),
    })
    .superRefine((value, ctx) => {
      if (value.reason === "other" && !value.note) {
        ctx.addIssue({
          code: "custom",
          path: ["note"],
          message: "Enter additional details",
        });
      }
    }),
]);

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

function productSort(sort: ProductSort = "updated-newest"): Record<string, 1 | -1> {
  switch (sort) {
    case "updated-oldest":
      return { updatedAt: 1 };
    case "name-asc":
      return { name: 1 };
    case "name-desc":
      return { name: -1 };
    case "price-high":
      return { unitPrice: -1 };
    case "price-low":
      return { unitPrice: 1 };
    case "updated-newest":
    default:
      return { updatedAt: -1 };
  }
}

function buildProductListFilter(
  input: Pick<ListAdminProductsInput, "status" | "q" | "from" | "toExclusive">,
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
      { name: { $regex: pattern, $options: "i" } },
      { brand: { $regex: pattern, $options: "i" } },
      { sku: { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

export function parseProductListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;

  const status =
    statusValue &&
    (PRODUCT_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as ProductStatus)
      : undefined;
  const sort =
    sortValue && (PRODUCT_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as ProductSort)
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

export async function listAdminProducts(
  input: ListAdminProductsInput,
): Promise<PaginatedResult<PublicAdminProduct>> {
  const filter = buildProductListFilter(input);

  const [total, products] = await Promise.all([
    ProductModel.countDocuments(filter),
    ProductModel.find(filter)
      .sort(productSort(input.sort))
      .skip(input.skip)
      .limit(input.limit)
      .select(
        "name brand sku images unitPrice stock status reviewReason reviewNote vendorId categoryId createdAt updatedAt",
      ),
  ]);

  const vendorIds = [
    ...new Set(
      products
        .filter((product) => product.vendorId)
        .map((product) => String(product.vendorId)),
    ),
  ];
  const categoryIds = products.map(
    (product) => product.categoryId as Types.ObjectId,
  );

  const [vendors, categoryMap] = await Promise.all([
    VendorModel.find({ _id: { $in: vendorIds } }).select("tradingName"),
    getCategorySummaries(categoryIds),
  ]);

  const vendorById = new Map(
    vendors.map((vendor) => [vendor.id, vendor.tradingName] as const),
  );

  const items = products.map((product) => {
    const categoryInfo = categoryMap.get(product.categoryId.toString());
    return toPublicAdminProduct(
      product,
      product.vendorId
        ? (vendorById.get(String(product.vendorId)) ?? null)
        : null,
      categoryInfo
        ? {
            id: categoryInfo.category.id,
            name: categoryInfo.category.name,
            parentName: categoryInfo.parent.name,
          }
        : null,
    );
  });

  return paginatedResult(items, total, input.page, input.limit);
}

function toPublicAdminProduct(
  product: {
    id: string;
    name: string;
    brand: string;
    sku: string;
    images?: string[] | null;
    unitPrice: number;
    stock: number;
    status: ProductStatus;
    reviewReason?: ProductRejectReason | string | null;
    reviewNote?: string | null;
    vendorId?: Types.ObjectId | string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  vendorName: string | null,
  category: PublicAdminProduct["category"],
): PublicAdminProduct {
  const reviewReason =
    product.reviewReason &&
    (PRODUCT_REJECT_REASONS as readonly string[]).includes(product.reviewReason)
      ? (product.reviewReason as ProductRejectReason)
      : null;

  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    sku: product.sku,
    images: product.images ?? [],
    unitPrice: product.unitPrice,
    stock: product.stock,
    status: product.status,
    reviewReason,
    reviewReasonLabel: reviewReason
      ? PRODUCT_REJECT_REASON_LABELS[reviewReason]
      : null,
    reviewNote: product.reviewNote?.trim() || null,
    vendor:
      vendorName && product.vendorId
        ? {
            id: String(product.vendorId),
            tradingName: vendorName,
          }
        : null,
    category,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

async function toPublicAdminProductById(
  product: InstanceType<typeof ProductModel>,
): Promise<PublicAdminProduct> {
  const [vendor, categoryMap] = await Promise.all([
    product.vendorId
      ? VendorModel.findById(product.vendorId).select("tradingName")
      : Promise.resolve(null),
    getCategorySummaries([product.categoryId as Types.ObjectId]),
  ]);
  const categoryInfo = categoryMap.get(product.categoryId.toString());

  return toPublicAdminProduct(
    product,
    vendor?.tradingName ?? null,
    categoryInfo
      ? {
          id: categoryInfo.category.id,
          name: categoryInfo.category.name,
          parentName: categoryInfo.parent.name,
        }
      : null,
  );
}

export async function reviewProduct(
  productId: string,
  input: unknown,
  reviewedByStaffId: string,
): Promise<PublicAdminProduct> {
  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Product not found", 404);
  }

  const parsed = reviewProductSchema.parse(input);
  const product = await ProductModel.findById(productId);
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  if (product.status !== "pending_review") {
    throw new AppError("Only pending listings can be reviewed", 409);
  }

  const now = new Date();
  product.reviewedAt = now;
  product.reviewedBy = new Types.ObjectId(reviewedByStaffId);

  if (parsed.action === "approve") {
    product.status = "active";
    product.publishedAt = now;
    product.set("reviewReason", undefined);
    product.set("reviewNote", undefined);
  } else {
    product.status = "rejected";
    product.reviewReason = parsed.reason;
    product.reviewNote = parsed.note?.trim() || undefined;
    product.publishedAt = null;
  }

  await product.save();

  if (parsed.action === "reject" && product.vendorId) {
    try {
      await sendProductListingRejectedEmail({
        vendorId: String(product.vendorId),
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        reason: parsed.reason,
        note: product.reviewNote,
      });
    } catch (error) {
      console.error("Failed to send listing rejection email:", error);
    }
  }

  return toPublicAdminProductById(product);
}

export type ProductMetricsTrend = "up" | "down" | "flat";

export type ProductMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type ProductMetricsBucket = {
  count: number;
  changePercent: number;
  trend: ProductMetricsTrend;
  series: ProductMetricsSeriesPoint[];
};

export type AdminProductMetrics = {
  all: ProductMetricsBucket;
  active: ProductMetricsBucket;
  inactive: ProductMetricsBucket;
  pendingReview: ProductMetricsBucket;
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
  const series: ProductMetricsSeriesPoint[] = [];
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
  series: ProductMetricsSeriesPoint[],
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
): Pick<ProductMetricsBucket, "changePercent" | "trend"> {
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
  series: ProductMetricsSeriesPoint[],
): ProductMetricsBucket {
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
 * Totals are current catalog state (optionally scoped by createdAt from/to).
 */
export async function getProductMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminProductMetrics> {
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
    ProductModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      createdCurrent: Array<{ count: number }>;
      createdPrior: Array<{ count: number }>;
      activeCurrent: Array<{ count: number }>;
      activePrior: Array<{ count: number }>;
      inactiveCurrent: Array<{ count: number }>;
      inactivePrior: Array<{ count: number }>;
      pendingCurrent: Array<{ count: number }>;
      pendingPrior: Array<{ count: number }>;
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
                status: "inactive",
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
                status: "inactive",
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
        },
      },
    ]).then((rows) => rows[0]),
    ProductModel.find({
      createdAt: { $gte: currentStart, $lt: currentEndExclusive },
    })
      .select("status createdAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const activeSeries = emptySeries(currentStart, seriesDayCount);
  const inactiveSeries = emptySeries(currentStart, seriesDayCount);
  const pendingSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.createdAt);
    if (doc.status === "active") {
      bumpSeriesValue(indexByDate, activeSeries, doc.createdAt);
    }
    if (doc.status === "inactive") {
      bumpSeriesValue(indexByDate, inactiveSeries, doc.createdAt);
    }
    if (doc.status === "pending_review") {
      bumpSeriesValue(indexByDate, pendingSeries, doc.createdAt);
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
      byStatus.inactive ?? 0,
      facetCount(result?.inactiveCurrent),
      facetCount(result?.inactivePrior),
      inactiveSeries,
    ),
    pendingReview: buildMetricsBucket(
      byStatus.pending_review ?? 0,
      facetCount(result?.pendingCurrent),
      facetCount(result?.pendingPrior),
      pendingSeries,
    ),
  };
}
