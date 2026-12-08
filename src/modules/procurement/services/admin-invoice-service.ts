import { Types } from "mongoose";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { CorporateModel } from "../../organizations/models/corporate.js";
import {
  isInvoiceOverdue,
  overdueInvoiceMongoFilter,
} from "../lib/invoice-overdue.js";
import {
  INVOICE_STATUSES,
  InvoiceModel,
  type Invoice,
  type InvoiceStatus,
} from "../models/invoice.js";

export const INVOICE_SORTS = [
  "issued-newest",
  "issued-oldest",
  "total-high",
  "total-low",
] as const;

export type InvoiceSort = (typeof INVOICE_SORTS)[number];

export const ADMIN_INVOICE_STATUS_FILTERS = [
  ...INVOICE_STATUSES,
  "overdue",
] as const;

export type AdminInvoiceStatusFilter =
  (typeof ADMIN_INVOICE_STATUS_FILTERS)[number];

export type PublicAdminInvoiceBillTo = {
  name: string;
  branchLabel: string;
  line1: string;
  city: string;
  state: string;
};

export type PublicAdminInvoiceLine = {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  imageUrl: string;
  unit: string;
  unitLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type PublicAdminInvoiceCorporate = {
  id: string;
  businessName: string;
  email: string;
  phone: string;
};

export type PublicAdminInvoice = {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  isOverdue: boolean;
  corporate: PublicAdminInvoiceCorporate | null;
  billTo: PublicAdminInvoiceBillTo;
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  amountReceived: number;
  overpaymentAmount: number;
  currency: string;
  orderId: string | null;
  issuedAt: string;
  dueDate: string;
  paidAt: string | null;
  paymentTermsDays: number;
  notes: string;
  lines: PublicAdminInvoiceLine[];
  createdAt: string;
  updatedAt: string;
};

/** Same document as the list row — kept for the dedicated GET. */
export type PublicAdminInvoiceDetail = PublicAdminInvoice;

type InvoiceRow = Pick<
  Invoice,
  | "invoiceNumber"
  | "status"
  | "corporateId"
  | "billTo"
  | "itemCount"
  | "subtotal"
  | "discount"
  | "shipping"
  | "vat"
  | "total"
  | "amountReceived"
  | "overpaymentAmount"
  | "currency"
  | "orderId"
  | "issuedAt"
  | "dueDate"
  | "paidAt"
  | "paymentTermsDays"
  | "notes"
  | "lines"
> & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};

function toPublicCorporate(
  corporateId: string | null,
  corporate:
    | {
        id: string;
        businessName: string;
        email?: string | null;
        phone?: string | null;
      }
    | null
    | undefined,
): PublicAdminInvoiceCorporate | null {
  if (!corporateId || !corporate) return null;
  return {
    id: corporateId,
    businessName: corporate.businessName,
    email: corporate.email?.trim() || "",
    phone: corporate.phone?.trim() || "",
  };
}

function toPublicAdminInvoice(
  invoice: InvoiceRow,
  corporate: PublicAdminInvoiceCorporate | null,
): PublicAdminInvoice {
  const status = invoice.status as InvoiceStatus;
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status,
    isOverdue: isInvoiceOverdue({
      status,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
    }),
    corporate,
    billTo: {
      name: invoice.billTo?.name ?? "",
      branchLabel: invoice.billTo?.branchLabel ?? "",
      line1: invoice.billTo?.line1 ?? "",
      city: invoice.billTo?.city ?? "",
      state: invoice.billTo?.state ?? "",
    },
    itemCount: invoice.itemCount,
    subtotal: invoice.subtotal,
    discount: invoice.discount,
    shipping: invoice.shipping,
    vat: invoice.vat,
    total: invoice.total,
    amountReceived: invoice.amountReceived ?? 0,
    overpaymentAmount: invoice.overpaymentAmount ?? 0,
    currency: invoice.currency,
    orderId: invoice.orderId ? String(invoice.orderId) : null,
    issuedAt: invoice.issuedAt.toISOString(),
    dueDate: invoice.dueDate.toISOString(),
    paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
    paymentTermsDays: invoice.paymentTermsDays,
    notes: invoice.notes ?? "",
    lines: (invoice.lines ?? []).map((line) => ({
      productId: String(line.productId),
      name: line.name,
      sku: line.sku ?? "",
      categoryName: line.categoryName ?? "",
      imageUrl: line.imageUrl ?? "",
      unit: line.unit,
      unitLabel: line.unitLabel,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
    createdAt: invoice.createdAt.toISOString(),
    updatedAt: invoice.updatedAt.toISOString(),
  };
}

export type ListAdminInvoicesInput = PaginationInput & {
  status?: AdminInvoiceStatusFilter;
  sort?: InvoiceSort;
  q?: string;
  corporateId?: string;
  from?: Date;
  toExclusive?: Date;
};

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

function invoiceSort(sort: InvoiceSort = "issued-newest"): Record<string, 1 | -1> {
  switch (sort) {
    case "issued-oldest":
      return { issuedAt: 1 };
    case "total-high":
      return { total: -1 };
    case "total-low":
      return { total: 1 };
    case "issued-newest":
    default:
      return { issuedAt: -1 };
  }
}

async function buildInvoiceListFilter(
  input: Pick<
    ListAdminInvoicesInput,
    "status" | "q" | "corporateId" | "from" | "toExclusive"
  >,
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};

  if (input.status === "overdue") {
    Object.assign(filter, overdueInvoiceMongoFilter());
  } else if (input.status) {
    filter.status = input.status;
  }

  if (input.corporateId && Types.ObjectId.isValid(input.corporateId)) {
    filter.corporateId = new Types.ObjectId(input.corporateId);
  }

  if (input.from || input.toExclusive) {
    filter.issuedAt = {
      ...(input.from ? { $gte: input.from } : {}),
      ...(input.toExclusive ? { $lt: input.toExclusive } : {}),
    };
  }

  const term = input.q?.trim();
  if (!term) return filter;

  const pattern = escapeRegex(term);
  const or: Record<string, unknown>[] = [
    { invoiceNumber: { $regex: pattern, $options: "i" } },
    { "billTo.name": { $regex: pattern, $options: "i" } },
    { "billTo.city": { $regex: pattern, $options: "i" } },
    { "billTo.state": { $regex: pattern, $options: "i" } },
  ];

  const corporates = await CorporateModel.find({
    businessName: { $regex: pattern, $options: "i" },
  }).select("_id");

  if (corporates.length > 0) {
    or.push({
      corporateId: { $in: corporates.map((corporate) => corporate._id) },
    });
  }

  filter.$or = or;
  return filter;
}

export function parseInvoiceListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;
  const corporateIdValue =
    typeof query.corporateId === "string" ? query.corporateId : undefined;

  const status =
    statusValue &&
    (ADMIN_INVOICE_STATUS_FILTERS as readonly string[]).includes(statusValue)
      ? (statusValue as AdminInvoiceStatusFilter)
      : undefined;
  const sort =
    sortValue && (INVOICE_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as InvoiceSort)
      : undefined;

  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  const toExclusive = toDay ? addUtcDays(toDay, 1) : undefined;

  return {
    status,
    sort,
    q: searchValue?.trim() || undefined,
    corporateId: corporateIdValue?.trim() || undefined,
    from: from ?? undefined,
    toExclusive,
  };
}

export async function listAdminInvoices(
  input: ListAdminInvoicesInput,
): Promise<PaginatedResult<PublicAdminInvoice>> {
  const filter = await buildInvoiceListFilter(input);

  const [total, invoices] = await Promise.all([
    InvoiceModel.countDocuments(filter),
    InvoiceModel.find(filter)
      .sort(invoiceSort(input.sort))
      .skip(input.skip)
      .limit(input.limit)
      .select(
        "invoiceNumber status corporateId billTo itemCount subtotal discount shipping vat total amountReceived overpaymentAmount currency orderId issuedAt dueDate paidAt paymentTermsDays notes lines createdAt updatedAt",
      ),
  ]);

  const corporateIds = [
    ...new Set(
      invoices
        .map((invoice) => invoice.corporateId?.toString())
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const corporates =
    corporateIds.length === 0
      ? []
      : await CorporateModel.find({ _id: { $in: corporateIds } }).select(
          "businessName email phone",
        );

  const corporateById = new Map(
    corporates.map((corporate) => [corporate.id, corporate] as const),
  );

  const items = invoices.map((invoice) => {
    const corporateId = invoice.corporateId?.toString() ?? null;
    return toPublicAdminInvoice(
      invoice,
      toPublicCorporate(
        corporateId,
        corporateId ? corporateById.get(corporateId) : null,
      ),
    );
  });

  return paginatedResult(items, total, input.page, input.limit);
}

export async function getAdminInvoice(
  invoiceId: string,
): Promise<PublicAdminInvoiceDetail> {
  if (!Types.ObjectId.isValid(invoiceId)) {
    throw new AppError("Invoice not found", 404);
  }

  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice) {
    throw new AppError("Invoice not found", 404);
  }

  const corporate = invoice.corporateId
    ? await CorporateModel.findById(invoice.corporateId).select(
        "businessName email phone",
      )
    : null;

  return toPublicAdminInvoice(
    invoice,
    toPublicCorporate(invoice.corporateId?.toString() ?? null, corporate),
  );
}

export type InvoiceMetricsTrend = "up" | "down" | "flat";

export type InvoiceMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type InvoiceMetricsBucket = {
  count: number;
  changePercent: number;
  trend: InvoiceMetricsTrend;
  series: InvoiceMetricsSeriesPoint[];
};

export type AdminInvoiceMetrics = {
  all: InvoiceMetricsBucket;
  unpaid: InvoiceMetricsBucket;
  paid: InvoiceMetricsBucket;
  overdue: InvoiceMetricsBucket;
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
  const series: InvoiceMetricsSeriesPoint[] = [];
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
  series: InvoiceMetricsSeriesPoint[],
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
): Pick<InvoiceMetricsBucket, "changePercent" | "trend"> {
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
  series: InvoiceMetricsSeriesPoint[],
): InvoiceMetricsBucket {
  return {
    count,
    series,
    ...resolveMetricsTrend(current, prior),
  };
}

function facetCount(rows: Array<{ count: number }> | undefined) {
  return rows?.[0]?.count ?? 0;
}

function parseIssuedDateRange(query: Record<string, unknown>) {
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
 * Snapshot counts + MoM activity + daily sparklines.
 * Overdue is derived (unpaid past dueDate). Cancelled stays off the strip.
 */
export async function getInvoiceMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminInvoiceMetrics> {
  const today = startOfUtcDay(new Date());
  const issuedRange = parseIssuedDateRange(query);
  const overdueMatch = overdueInvoiceMongoFilter(today);

  const currentStart =
    issuedRange?.start ?? addUtcDays(today, -(METRICS_SERIES_DAYS - 1));
  const currentEndExclusive =
    issuedRange?.endExclusive ?? addUtcDays(today, 1);
  const seriesDayCount = daysBetweenUtc(currentStart, currentEndExclusive);

  const thisMonthStart = startOfUtcMonth(today);
  const lastMonthStart = addUtcMonths(thisMonthStart, -1);
  const nextMonthStart = addUtcMonths(thisMonthStart, 1);

  const compareStart = issuedRange
    ? addUtcDays(currentStart, -seriesDayCount)
    : lastMonthStart;
  const compareEndExclusive = issuedRange ? currentStart : thisMonthStart;
  const activityStart = issuedRange ? currentStart : thisMonthStart;
  const activityEndExclusive = issuedRange
    ? currentEndExclusive
    : nextMonthStart;
  const overdueActivityEnd =
    activityEndExclusive.getTime() < today.getTime()
      ? activityEndExclusive
      : today;
  const overdueCompareEnd =
    compareEndExclusive.getTime() < today.getTime()
      ? compareEndExclusive
      : today;

  const snapshotMatch = issuedRange
    ? {
        issuedAt: {
          $gte: issuedRange.start,
          $lt: issuedRange.endExclusive,
        },
      }
    : {};

  const [result, seriesDocs] = await Promise.all([
    InvoiceModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      overdueSnapshot: Array<{ count: number }>;
      issuedCurrent: Array<{ count: number }>;
      issuedPrior: Array<{ count: number }>;
      unpaidCurrent: Array<{ count: number }>;
      unpaidPrior: Array<{ count: number }>;
      paidCurrent: Array<{ count: number }>;
      paidPrior: Array<{ count: number }>;
      overdueCurrent: Array<{ count: number }>;
      overduePrior: Array<{ count: number }>;
    }>([
      {
        $facet: {
          byStatus: [
            ...(Object.keys(snapshotMatch).length > 0
              ? [{ $match: snapshotMatch }]
              : []),
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          overdueSnapshot: [
            { $match: { ...snapshotMatch, ...overdueMatch } },
            { $count: "count" },
          ],
          issuedCurrent: [
            {
              $match: {
                issuedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          issuedPrior: [
            {
              $match: {
                issuedAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          unpaidCurrent: [
            {
              $match: {
                status: "unpaid",
                issuedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          unpaidPrior: [
            {
              $match: {
                status: "unpaid",
                issuedAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          paidCurrent: [
            {
              $match: {
                status: "paid",
                paidAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          paidPrior: [
            {
              $match: {
                status: "paid",
                paidAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          overdueCurrent: [
            {
              $match: {
                status: "unpaid",
                dueDate: {
                  $gte: activityStart,
                  $lt: overdueActivityEnd,
                },
              },
            },
            { $count: "count" },
          ],
          overduePrior: [
            {
              $match: {
                status: "unpaid",
                dueDate: {
                  $gte: compareStart,
                  $lt: overdueCompareEnd,
                },
              },
            },
            { $count: "count" },
          ],
        },
      },
    ]).then((rows) => rows[0]),
    InvoiceModel.find({
      $or: [
        { issuedAt: { $gte: currentStart, $lt: currentEndExclusive } },
        { paidAt: { $gte: currentStart, $lt: currentEndExclusive } },
        {
          ...overdueMatch,
          dueDate: { $gte: currentStart, $lt: currentEndExclusive },
        },
      ],
    })
      .select("status issuedAt paidAt dueDate")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const unpaidSeries = emptySeries(currentStart, seriesDayCount);
  const paidSeries = emptySeries(currentStart, seriesDayCount);
  const overdueSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.issuedAt);
    if (doc.status === "unpaid") {
      bumpSeriesValue(indexByDate, unpaidSeries, doc.issuedAt);
    }
    if (doc.status === "paid") {
      bumpSeriesValue(indexByDate, paidSeries, doc.paidAt);
    }
    if (
      isInvoiceOverdue({
        status: doc.status as InvoiceStatus,
        dueDate: doc.dueDate,
        paidAt: doc.paidAt,
      })
    ) {
      bumpSeriesValue(indexByDate, overdueSeries, doc.dueDate);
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
      facetCount(result?.issuedCurrent),
      facetCount(result?.issuedPrior),
      allSeries,
    ),
    unpaid: buildMetricsBucket(
      byStatus.unpaid ?? 0,
      facetCount(result?.unpaidCurrent),
      facetCount(result?.unpaidPrior),
      unpaidSeries,
    ),
    paid: buildMetricsBucket(
      byStatus.paid ?? 0,
      facetCount(result?.paidCurrent),
      facetCount(result?.paidPrior),
      paidSeries,
    ),
    overdue: buildMetricsBucket(
      facetCount(result?.overdueSnapshot),
      facetCount(result?.overdueCurrent),
      facetCount(result?.overduePrior),
      overdueSeries,
    ),
  };
}
