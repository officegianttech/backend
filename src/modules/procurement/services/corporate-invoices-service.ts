import { randomBytes } from "node:crypto";
import type { Request } from "express";
import mongoose, { Types, type HydratedDocument } from "mongoose";
import { env } from "../../../shared/config/env.js";
import {
  paginatedResult,
  parsePagination,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { recordAuditEvent } from "../../audit/services/audit-service.js";
import { UserModel } from "../../identity/models/user.js";
import { BranchModel } from "../../organizations/models/branch.js";
import { requireCorporatePermission } from "../../organizations/lib/require-corporate-permission.js";
import {
  fromPaystackAmountKobo,
  initializePaystackTransaction,
  paystackChannel,
  toPaystackAmountKobo,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from "../../payments/lib/paystack.js";
import { isInvoiceOverdue } from "../lib/invoice-overdue.js";
import { computeLinesMoney } from "../lib/order-from-requisition.js";
import {
  createInvoiceNumber,
  DEFAULT_INVOICE_PAYMENT_TERMS_DAYS,
  InvoiceModel,
  type Invoice,
  type InvoiceStatus,
} from "../models/invoice.js";
import {
  PaymentModel,
  type Payment,
  type PaymentStatus,
} from "../models/payment.js";
import {
  RequisitionModel,
  type Requisition,
} from "../models/requisition.js";
import {
  createCorporateOrderFromPaidInvoice,
  recordOrderCreatedAudit,
} from "./corporate-orders-service.js";
import {
  isMarketplacePayment,
  settleMarketplacePayment,
} from "./marketplace-checkout-service.js";

type RequisitionDoc = HydratedDocument<Requisition>;
type InvoiceDoc = HydratedDocument<Invoice>;
type PaymentDoc = HydratedDocument<Payment>;

function isDuplicateKey(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: number }).code === 11000,
  );
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Normalize legacy statuses until migration has run. */
function normalizeStoredStatus(status: string): InvoiceStatus {
  if (status === "paid") return "paid";
  if (status === "cancelled") return "cancelled";
  return "unpaid";
}

export type PublicInvoiceLine = {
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

export type PublicInvoice = {
  id: string;
  invoiceNumber: string;
  requisitionId: string;
  orderId: string | null;
  branchId: string;
  status: InvoiceStatus;
  /** Derived from dueDate when status is unpaid — not persisted. */
  isOverdue: boolean;
  issuedAt: string;
  dueDate: string;
  paidAt: string | null;
  paymentTermsDays: number;
  billTo: {
    name: string;
    branchLabel: string;
    line1: string;
    city: string;
    state: string;
  };
  lines: PublicInvoiceLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  amountReceived: number;
  overpaymentAmount: number;
  currency: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicPayment = {
  id: string;
  invoiceId: string | null;
  source: string;
  userId: string | null;
  checkoutId: string | null;
  orderId: string | null;
  amount: number;
  verifiedAmount: number;
  verifiedCurrency: string;
  overpaymentAmount: number;
  currency: string;
  method: string;
  channel: string;
  status: PaymentStatus;
  reference: string;
  providerReference: string;
  customerEmail: string;
  initiatedAt: string;
  settledAt: string | null;
  failureReason: string;
};

export function toPublicInvoice(doc: InvoiceDoc | Invoice): PublicInvoice {
  const status = normalizeStoredStatus(doc.status);
  return {
    id: String(doc._id),
    invoiceNumber: doc.invoiceNumber,
    requisitionId: String(doc.requisitionId),
    orderId: doc.orderId ? String(doc.orderId) : null,
    branchId: String(doc.branchId),
    status,
    isOverdue: isInvoiceOverdue({ ...doc, status }),
    issuedAt: new Date(doc.issuedAt).toISOString(),
    dueDate: new Date(doc.dueDate).toISOString(),
    paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
    paymentTermsDays: doc.paymentTermsDays,
    billTo: {
      name: doc.billTo.name,
      branchLabel: doc.billTo.branchLabel,
      line1: doc.billTo.line1 ?? "",
      city: doc.billTo.city ?? "",
      state: doc.billTo.state ?? "",
    },
    lines: doc.lines.map((line) => ({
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
    itemCount: doc.itemCount,
    subtotal: doc.subtotal,
    discount: doc.discount,
    shipping: doc.shipping,
    vat: doc.vat,
    total: doc.total,
    amountReceived: doc.amountReceived ?? 0,
    overpaymentAmount: doc.overpaymentAmount ?? 0,
    currency: doc.currency,
    notes: doc.notes ?? "",
    createdAt: new Date(
      (doc as InvoiceDoc).createdAt ?? doc.issuedAt,
    ).toISOString(),
    updatedAt: new Date(
      (doc as InvoiceDoc).updatedAt ?? doc.issuedAt,
    ).toISOString(),
  };
}

export function toPublicPayment(doc: PaymentDoc | Payment): PublicPayment {
  return {
    id: String(doc._id),
    invoiceId: doc.invoiceId ? String(doc.invoiceId) : null,
    source: doc.source === "marketplace_checkout" ? "marketplace_checkout" : "invoice",
    userId: doc.userId ? String(doc.userId) : null,
    checkoutId: doc.checkoutId ? String(doc.checkoutId) : null,
    orderId: doc.orderId ? String(doc.orderId) : null,
    amount: doc.amount,
    verifiedAmount: doc.verifiedAmount ?? 0,
    verifiedCurrency: doc.verifiedCurrency ?? "",
    overpaymentAmount: doc.overpaymentAmount ?? 0,
    currency: doc.currency,
    method: doc.method,
    channel: doc.channel ?? "",
    status: doc.status,
    reference: doc.reference,
    providerReference: doc.providerReference ?? "",
    customerEmail: doc.customerEmail ?? "",
    initiatedAt: new Date(doc.initiatedAt).toISOString(),
    settledAt: doc.settledAt ? new Date(doc.settledAt).toISOString() : null,
    failureReason: doc.failureReason ?? "",
  };
}

/**
 * Approve a pending requisition and issue its invoice (no order / stock yet).
 */
export async function issueInvoiceOnApprove(input: {
  corporateId: Types.ObjectId;
  actorUserId: Types.ObjectId;
  corporateBusinessName: string;
  requisition: RequisitionDoc;
  approvalNote: string;
  paymentTermsDays?: number;
}): Promise<{
  requisition: RequisitionDoc;
  invoice: InvoiceDoc;
  created: boolean;
}> {
  const {
    corporateId,
    actorUserId,
    corporateBusinessName,
    requisition,
    approvalNote,
    paymentTermsDays = DEFAULT_INVOICE_PAYMENT_TERMS_DAYS,
  } = input;

  if (requisition.status === "approved" && requisition.invoiceId) {
    const existing = await InvoiceModel.findById(requisition.invoiceId);
    if (existing) {
      const locked = await RequisitionModel.findById(requisition._id);
      if (!locked) throw new AppError("Requisition not found", 404);
      return { requisition: locked, invoice: existing, created: false };
    }
    throw new AppError(
      "Approved requisition is missing its invoice — contact support",
      500,
    );
  }

  if (requisition.status !== "pending_approval") {
    throw new AppError("Only pending requisitions can be approved", 400);
  }

  if (!requisition.lines || requisition.lines.length === 0) {
    throw new AppError("Add at least one item before approving", 400);
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const locked = await RequisitionModel.findOne({
      _id: requisition._id,
      corporateId,
    }).session(session);

    if (!locked) throw new AppError("Requisition not found", 404);

    if (locked.status === "approved" && locked.invoiceId) {
      const existing = await InvoiceModel.findById(locked.invoiceId).session(
        session,
      );
      if (existing) {
        await session.commitTransaction();
        return { requisition: locked, invoice: existing, created: false };
      }
    }

    if (locked.status !== "pending_approval") {
      throw new AppError("Only pending requisitions can be approved", 400);
    }

    const branch = await BranchModel.findOne({
      _id: locked.branchId,
      corporateId,
      status: "active",
    }).session(session);
    if (!branch) {
      throw new AppError("Delivery branch is inactive or missing", 400);
    }

    const money = computeLinesMoney(locked.lines);
    const issuedAt = new Date();
    const dueDate = addDays(issuedAt, paymentTermsDays);

    let invoice: InvoiceDoc | null = null;
    let lastError: unknown;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await InvoiceModel.create(
          [
            {
              invoiceNumber: createInvoiceNumber(issuedAt),
              corporateId,
              requisitionId: locked._id,
              orderId: null,
              branchId: locked.branchId,
              issuedByUserId: actorUserId,
              status: "unpaid",
              issuedAt,
              dueDate,
              paidAt: null,
              amountReceived: 0,
              overpaymentAmount: 0,
              paidPaymentId: null,
              paymentTermsDays,
              billTo: {
                name: corporateBusinessName.trim() || "Corporate",
                branchLabel: branch.name,
                line1: branch.line1 ?? "",
                city: branch.city ?? "",
                state: branch.state ?? "",
              },
              lines: money.lines.map((line) => ({
                productId: line.productId,
                name: line.name,
                sku: line.sku,
                categoryName: line.categoryName,
                imageUrl: line.imageUrl,
                unit: line.unit,
                unitLabel: line.unitLabel,
                unitPrice: line.unitPrice,
                quantity: line.quantity,
                lineTotal: line.lineTotal,
              })),
              itemCount: money.itemCount,
              subtotal: money.subtotal,
              discount: 0,
              shipping: 0,
              vat: 0,
              total: money.subtotal,
              currency: "NGN",
              notes: approvalNote.trim(),
            },
          ],
          { session },
        );
        invoice = created[0] ?? null;
        break;
      } catch (error) {
        lastError = error;
        if (!isDuplicateKey(error)) throw error;
        const existing = await InvoiceModel.findOne({
          requisitionId: locked._id,
        }).session(session);
        if (existing) {
          invoice = existing;
          break;
        }
      }
    }

    if (!invoice) {
      throw lastError instanceof Error
        ? lastError
        : new AppError("Could not create invoice", 500);
    }

    const updated = await RequisitionModel.findOneAndUpdate(
      {
        _id: locked._id,
        corporateId,
        status: "pending_approval",
      },
      {
        $set: {
          status: "approved",
          decidedAt: issuedAt,
          decidedByUserId: actorUserId,
          decisionNote: approvalNote.trim(),
          rejectionReason: null,
          rejectionDetails: "",
          invoiceId: invoice._id,
          orderId: null,
          itemCount: money.itemCount,
          estimatedTotal: money.subtotal,
        },
      },
      { new: true, session },
    );

    if (!updated) {
      throw new AppError("Only pending requisitions can be approved", 400);
    }

    await session.commitTransaction();
    return { requisition: updated, invoice, created: true };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

const INVOICE_LIST_STATUSES = ["unpaid", "paid", "cancelled"] as const;

type InvoiceListStatus = (typeof INVOICE_LIST_STATUSES)[number];

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

type IssuedDateRange = {
  start: Date;
  endExclusive: Date;
};

function parseUtcDayStart(raw: unknown): Date | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return null;
  }
  const [year, month, day] = raw.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(Date.UTC(year, month - 1, day));
}

function parseIssuedDateRange(query: Request["query"]): IssuedDateRange | null {
  const start = parseUtcDayStart(query.from);
  if (!start) return null;

  const endDay = parseUtcDayStart(query.to) ?? start;
  const endExclusive = addUtcDays(endDay, 1);
  if (endExclusive <= start) {
    return { start, endExclusive: addUtcDays(start, 1) };
  }
  return { start, endExclusive };
}

function applyIssuedDateRange(
  filter: Record<string, unknown>,
  range: IssuedDateRange | null,
) {
  if (!range) return filter;
  filter.issuedAt = { $gte: range.start, $lt: range.endExclusive };
  return filter;
}

function buildInvoiceListFilter(
  corporateId: Types.ObjectId,
  status: InvoiceListStatus | null,
  search: string | null,
  issuedRange: IssuedDateRange | null,
): Record<string, unknown> {
  const filter: Record<string, unknown> = { corporateId };
  if (status) filter.status = status;
  applyIssuedDateRange(filter, issuedRange);

  const term = search?.trim();
  if (term) {
    const pattern = escapeRegex(term);
    filter.$or = [
      { invoiceNumber: { $regex: pattern, $options: "i" } },
      { "billTo.branchLabel": { $regex: pattern, $options: "i" } },
      { "billTo.name": { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

function resolveInvoiceListSort(
  sortRaw: string | null,
): Record<string, 1 | -1> {
  switch (sortRaw) {
    case "issued-asc":
      return { issuedAt: 1 };
    case "total-desc":
      return { total: -1, issuedAt: -1 };
    case "total-asc":
      return { total: 1, issuedAt: -1 };
    case "issued-desc":
    default:
      return { issuedAt: -1 };
  }
}

export async function listCorporateInvoices(req: Request) {
  const { corporate } = await requireCorporatePermission(req, "invoices.view");
  const { page, limit, skip } = parsePagination(req.query);

  const statusRaw =
    typeof req.query.status === "string" ? req.query.status : null;
  const status =
    statusRaw &&
    (INVOICE_LIST_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as InvoiceListStatus)
      : null;

  const sortRaw = typeof req.query.sort === "string" ? req.query.sort : null;
  const sort = resolveInvoiceListSort(sortRaw);
  const searchRaw = typeof req.query.q === "string" ? req.query.q : null;
  const issuedRange = parseIssuedDateRange(req.query);
  const filter = buildInvoiceListFilter(
    corporate._id,
    status,
    searchRaw,
    issuedRange,
  );

  const [items, total] = await Promise.all([
    InvoiceModel.find(filter).sort(sort).skip(skip).limit(limit),
    InvoiceModel.countDocuments(filter),
  ]);

  return paginatedResult(
    items.map((item) => toPublicInvoice(item)),
    total,
    page,
    limit,
  );
}

export type InvoiceMetricsTrend = "up" | "down" | "flat";

export type InvoiceMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type InvoiceMetricsBucket = {
  count: number;
  total: number;
  /** Signed MoM % change in period activity (this month vs last). */
  changePercent: number;
  trend: InvoiceMetricsTrend;
  /** Daily activity for the last 30 UTC days (inclusive of today). */
  series: InvoiceMetricsSeriesPoint[];
};

export type CorporateInvoiceMetrics = {
  all: InvoiceMetricsBucket;
  unpaid: InvoiceMetricsBucket;
  paid: InvoiceMetricsBucket;
  cancelled: InvoiceMetricsBucket;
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

function addUtcDays(date: Date, days: number) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days,
    ),
  );
}

function toUtcDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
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
  thisMonth: number,
  lastMonth: number,
): Pick<InvoiceMetricsBucket, "changePercent" | "trend"> {
  if (thisMonth === lastMonth) {
    return { changePercent: 0, trend: "flat" };
  }
  if (lastMonth === 0) {
    return {
      changePercent: 100,
      trend: thisMonth > 0 ? "up" : "flat",
    };
  }

  const changePercent =
    Math.round(((thisMonth - lastMonth) / lastMonth) * 1000) / 10;
  return {
    changePercent,
    trend: changePercent > 0 ? "up" : changePercent < 0 ? "down" : "flat",
  };
}

function buildMetricsBucket(
  count: number,
  total: number,
  thisMonth: number,
  lastMonth: number,
  series: InvoiceMetricsSeriesPoint[],
): InvoiceMetricsBucket {
  return {
    count,
    total,
    series,
    ...resolveMetricsTrend(thisMonth, lastMonth),
  };
}

function facetCount(rows: Array<{ count: number }> | undefined) {
  return rows?.[0]?.count ?? 0;
}

function daysBetweenUtc(start: Date, endExclusive: Date) {
  return Math.max(
    1,
    Math.round((endExclusive.getTime() - start.getTime()) / 86_400_000),
  );
}

export async function getCorporateInvoiceMetrics(req: Request) {
  const { corporate } = await requireCorporatePermission(req, "invoices.view");

  const today = startOfUtcDay(new Date());
  const issuedRange = parseIssuedDateRange(req.query);

  // Selected window for totals + series. Default: last 30 UTC days for series,
  // all-time for status totals when no date filter is applied.
  const currentStart =
    issuedRange?.start ?? addUtcDays(today, -(METRICS_SERIES_DAYS - 1));
  const currentEndExclusive = issuedRange?.endExclusive ?? addUtcDays(today, 1);
  const seriesDayCount = daysBetweenUtc(currentStart, currentEndExclusive);

  // Prior window of equal length for trend comparison.
  // With no date filter, keep calendar this-month vs last-month.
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

  const [result, seriesDocs] = await Promise.all([
    InvoiceModel.aggregate<{
      byStatus: Array<{ _id: string; count: number; total: number }>;
      issuedCurrent: Array<{ count: number }>;
      issuedPrior: Array<{ count: number }>;
      unpaidCurrent: Array<{ count: number }>;
      unpaidPrior: Array<{ count: number }>;
      paidCurrent: Array<{ count: number }>;
      paidPrior: Array<{ count: number }>;
      cancelledCurrent: Array<{ count: number }>;
      cancelledPrior: Array<{ count: number }>;
    }>([
      { $match: { corporateId: corporate._id } },
      {
        $facet: {
          byStatus: [
            ...(issuedRange
              ? [
                  {
                    $match: {
                      issuedAt: {
                        $gte: issuedRange.start,
                        $lt: issuedRange.endExclusive,
                      },
                    },
                  },
                ]
              : []),
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
                total: { $sum: "$total" },
              },
            },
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
          cancelledCurrent: [
            {
              $match: {
                status: "cancelled",
                updatedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          cancelledPrior: [
            {
              $match: {
                status: "cancelled",
                updatedAt: {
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
    InvoiceModel.find({
      corporateId: corporate._id,
      $or: [
        { issuedAt: { $gte: currentStart, $lt: currentEndExclusive } },
        { paidAt: { $gte: currentStart, $lt: currentEndExclusive } },
        {
          status: "cancelled",
          updatedAt: { $gte: currentStart, $lt: currentEndExclusive },
        },
      ],
    })
      .select("status issuedAt paidAt updatedAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const unpaidSeries = emptySeries(currentStart, seriesDayCount);
  const paidSeries = emptySeries(currentStart, seriesDayCount);
  const cancelledSeries = emptySeries(currentStart, seriesDayCount);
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
    if (doc.status === "cancelled") {
      bumpSeriesValue(indexByDate, cancelledSeries, doc.updatedAt);
    }
  }

  const byStatus: Record<string, { count: number; total: number }> = {};
  for (const row of result?.byStatus ?? []) {
    byStatus[row._id] = { count: row.count, total: row.total };
  }

  const unpaidBase = byStatus.unpaid ?? { count: 0, total: 0 };
  const paidBase = byStatus.paid ?? { count: 0, total: 0 };
  const cancelledBase = byStatus.cancelled ?? { count: 0, total: 0 };

  return {
    all: buildMetricsBucket(
      unpaidBase.count + paidBase.count + cancelledBase.count,
      unpaidBase.total + paidBase.total + cancelledBase.total,
      facetCount(result?.issuedCurrent),
      facetCount(result?.issuedPrior),
      allSeries,
    ),
    unpaid: buildMetricsBucket(
      unpaidBase.count,
      unpaidBase.total,
      facetCount(result?.unpaidCurrent),
      facetCount(result?.unpaidPrior),
      unpaidSeries,
    ),
    paid: buildMetricsBucket(
      paidBase.count,
      paidBase.total,
      facetCount(result?.paidCurrent),
      facetCount(result?.paidPrior),
      paidSeries,
    ),
    cancelled: buildMetricsBucket(
      cancelledBase.count,
      cancelledBase.total,
      facetCount(result?.cancelledCurrent),
      facetCount(result?.cancelledPrior),
      cancelledSeries,
    ),
  } satisfies CorporateInvoiceMetrics;
}

export async function getCorporateInvoice(req: Request, invoiceId: string) {
  const { corporate } = await requireCorporatePermission(req, "invoices.view");
  if (!Types.ObjectId.isValid(invoiceId)) {
    throw new AppError("Invoice not found", 404);
  }
  const invoice = await InvoiceModel.findOne({
    _id: invoiceId,
    corporateId: corporate._id,
  });
  if (!invoice) throw new AppError("Invoice not found", 404);
  return toPublicInvoice(invoice);
}

function createPaymentReference(invoiceId: string) {
  return `og_${invoiceId}_${randomBytes(8).toString("hex")}`;
}

async function resolveCorporateOwnerEmail(corporate: {
  _id: Types.ObjectId;
  ownerUserId?: Types.ObjectId | null;
  email?: string | null;
}) {
  if (corporate.ownerUserId) {
    const owner = await UserModel.findById(corporate.ownerUserId).select(
      "email",
    );
    const ownerEmail = owner?.email?.trim().toLowerCase();
    if (ownerEmail) return ownerEmail;
  }

  const fallback = corporate.email?.trim().toLowerCase();
  if (fallback) return fallback;

  throw new AppError(
    "Corporate owner email is missing — update company profile before paying",
    400,
  );
}

async function loadInvoiceForPayment(
  corporateId: Types.ObjectId,
  invoiceId: string,
) {
  if (!Types.ObjectId.isValid(invoiceId)) {
    throw new AppError("Invoice not found", 404);
  }
  const invoice = await InvoiceModel.findOne({
    _id: invoiceId,
    corporateId,
  });
  if (!invoice) throw new AppError("Invoice not found", 404);
  return invoice;
}

type SettleResult = {
  invoice: ReturnType<typeof toPublicInvoice>;
  payment: ReturnType<typeof toPublicPayment>;
  orderCreated: boolean;
  orderId: string;
  orderNumber: string;
};

type SettleAttempt =
  | { ok: true; result: SettleResult }
  | { ok: false; reason: string; message: string };

type VerifiedChargeInput = {
  payment: PaymentDoc;
  providerReference: string;
  verifiedAmountKobo: number;
  verifiedCurrency: string;
  channel: string;
};

function nairaOverpayment(verifiedAmount: number, invoiceTotal: number) {
  return Math.max(0, Math.round((verifiedAmount - invoiceTotal) * 100) / 100);
}

async function failVerifiedPayment(
  payment: PaymentDoc,
  input: {
    providerReference: string;
    verifiedAmount: number;
    verifiedCurrency: string;
    channel?: string;
    failureReason: string;
  },
): Promise<PaymentDoc> {
  if (payment.status === "succeeded") return payment;

  const failed = await PaymentModel.findOneAndUpdate(
    {
      _id: payment._id,
      status: { $in: ["pending", "processing", "failed"] },
    },
    {
      $set: {
        status: "failed",
        providerReference: input.providerReference || payment.providerReference,
        verifiedAmount: input.verifiedAmount,
        verifiedCurrency: input.verifiedCurrency,
        ...(input.channel !== undefined ? { channel: input.channel } : {}),
        overpaymentAmount: 0,
        failureReason: input.failureReason,
      },
    },
    { new: true },
  );

  return failed ?? payment;
}

/**
 * Idempotent settle after Paystack confirms success.
 * Accepts verified amount >= invoice total (overpay is recorded, not revenue).
 * Underpay / currency mismatch / duplicate charges fail the payment and leave
 * the invoice unpaid (or already paid by another payment).
 */
async function attemptSettleVerifiedPayment(
  input: VerifiedChargeInput,
): Promise<SettleAttempt> {
  const { payment, providerReference, verifiedAmountKobo, channel } = input;
  const verifiedAmount = fromPaystackAmountKobo(verifiedAmountKobo);
  const verifiedCurrency = (input.verifiedCurrency || "").toUpperCase();

  const invoice = await InvoiceModel.findById(payment.invoiceId);
  if (!invoice) throw new AppError("Invoice not found", 404);
  if (!payment.corporateId) {
    throw new AppError("Payment does not match this invoice", 400);
  }

  if (invoice.corporateId.toString() !== payment.corporateId.toString()) {
    throw new AppError("Payment does not match this invoice", 400);
  }

  const expectedKobo = toPaystackAmountKobo(invoice.total);
  const currency = (invoice.currency || "NGN").toUpperCase();
  const overpaymentAmount = nairaOverpayment(verifiedAmount, invoice.total);

  async function reject(reason: string, message: string): Promise<SettleAttempt> {
    await failVerifiedPayment(payment, {
      providerReference,
      verifiedAmount,
      verifiedCurrency,
      channel,
      failureReason: message,
    });
    return { ok: false, reason, message };
  }

  if (invoice.status === "cancelled") {
    return reject("invoice_cancelled", "This invoice was cancelled");
  }

  if (verifiedCurrency && verifiedCurrency !== currency) {
    return reject(
      "currency_mismatch",
      "Paid currency does not match invoice",
    );
  }

  if (verifiedAmountKobo < expectedKobo) {
    return reject(
      "underpaid",
      "Paid amount is below the invoice total",
    );
  }

  const settledAt = new Date();
  const verificationFields = {
    providerReference: providerReference || payment.providerReference,
    verifiedAmount,
    verifiedCurrency,
    channel,
    overpaymentAmount,
    failureReason: "",
  };

  if (invoice.status !== "paid") {
    await InvoiceModel.collection.updateOne(
      {
        _id: invoice._id,
        status: { $nin: ["paid", "cancelled"] },
      },
      {
        $set: {
          status: "paid",
          paidAt: invoice.paidAt ?? settledAt,
          amountReceived: verifiedAmount,
          overpaymentAmount,
          paidPaymentId: payment._id,
        },
      },
    );
  }

  const paidInvoice = await InvoiceModel.findById(invoice._id);
  if (!paidInvoice) {
    throw new AppError("Invoice not found", 404);
  }
  if (paidInvoice.status === "cancelled") {
    return reject("invoice_cancelled", "This invoice was cancelled");
  }
  if (paidInvoice.status !== "paid") {
    throw new AppError("Could not mark invoice as paid", 500);
  }

  const winningPaymentId = paidInvoice.paidPaymentId
    ? String(paidInvoice.paidPaymentId)
    : null;
  if (winningPaymentId && winningPaymentId !== String(payment._id)) {
    return reject("already_paid", "This invoice is already paid");
  }
  if (
    !winningPaymentId &&
    invoice.status === "paid" &&
    payment.status !== "succeeded"
  ) {
    return reject("already_paid", "This invoice is already paid");
  }

  let settledPayment = payment;
  if (payment.status !== "succeeded") {
    const claimed = await PaymentModel.findOneAndUpdate(
      {
        _id: payment._id,
        status: { $in: ["pending", "processing", "failed"] },
      },
      {
        $set: {
          status: "succeeded",
          settledAt,
          ...verificationFields,
        },
      },
      { new: true },
    );
    if (claimed) {
      settledPayment = claimed;
    } else {
      const existing = await PaymentModel.findById(payment._id);
      if (!existing || existing.status !== "succeeded") {
        throw new AppError("Could not settle payment", 409);
      }
      settledPayment = existing;
    }
  } else {
    const patched = await PaymentModel.findByIdAndUpdate(
      payment._id,
      { $set: verificationFields },
      { new: true },
    );
    if (patched) settledPayment = patched;
  }

  const actorUserId = settledPayment.initiatedByUserId;
  const { order, fulfillments, created } =
    await createCorporateOrderFromPaidInvoice({
      corporateId: paidInvoice.corporateId,
      actorUserId,
      invoice: paidInvoice,
    });

  if (created) {
    const requisition = await RequisitionModel.findById(
      paidInvoice.requisitionId,
    );
    await recordOrderCreatedAudit({
      corporateId: paidInvoice.corporateId,
      actorUserId,
      order,
      fulfillmentCount: fulfillments.length,
      requisitionId: paidInvoice.requisitionId,
      requisitionName: requisition?.name ?? "Requisition",
    });

    await recordAuditEvent({
      corporateId: paidInvoice.corporateId,
      module: "procurement",
      action: "invoice.paid",
      actor: { type: "user", id: actorUserId },
      resource: {
        type: "invoice",
        id: paidInvoice._id,
        displayName: paidInvoice.invoiceNumber,
      },
      metadata: {
        paymentId: String(settledPayment._id),
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        amount: paidInvoice.total,
        amountReceived: verifiedAmount,
        overpaymentAmount,
        reference: settledPayment.reference,
      },
    });
  }

  const refreshed = await InvoiceModel.findById(paidInvoice._id);
  return {
    ok: true,
    result: {
      invoice: toPublicInvoice(refreshed ?? paidInvoice),
      payment: toPublicPayment(settledPayment),
      orderCreated: created,
      orderId: String(order._id),
      orderNumber: order.orderNumber,
    },
  };
}

async function settlePaidInvoice(
  input: VerifiedChargeInput,
): Promise<SettleResult> {
  const outcome = await attemptSettleVerifiedPayment(input);
  if (!outcome.ok) {
    throw new AppError(outcome.message, 400);
  }
  return outcome.result;
}

export async function initializeCorporateInvoicePayment(
  req: Request,
  invoiceId: string,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "invoices.pay",
  );

  const invoice = await loadInvoiceForPayment(corporate._id, invoiceId);

  if (invoice.status === "cancelled") {
    throw new AppError("This invoice was cancelled", 400);
  }

  if (invoice.status === "paid") {
    throw new AppError("This invoice is already paid", 400);
  }

  const ownerEmail = await resolveCorporateOwnerEmail(corporate);
  const reference = createPaymentReference(String(invoice._id));
  const amountKobo = toPaystackAmountKobo(invoice.total);
  const initiatedAt = new Date();

  const paymentCreated = await PaymentModel.create([
    {
      source: "invoice",
      userId: user._id,
      corporateId: corporate._id,
      invoiceId: invoice._id,
      amount: invoice.total,
      verifiedAmount: 0,
      verifiedCurrency: "",
      overpaymentAmount: 0,
      currency: invoice.currency || "NGN",
      method: "paystack",
      channel: "",
      status: "pending",
      reference,
      providerReference: "",
      customerEmail: ownerEmail,
      initiatedByUserId: user._id,
      initiatedAt,
      settledAt: null,
      failureReason: "",
    },
  ]);
  const payment = paymentCreated[0];
  if (!payment) throw new AppError("Could not create payment", 500);

  try {
    await PaymentModel.findByIdAndUpdate(payment._id, {
      $set: { status: "processing" },
    });

    const initialized = await initializePaystackTransaction({
      email: ownerEmail,
      amountKobo,
      reference,
      currency: invoice.currency || "NGN",
      metadata: {
        invoiceId: String(invoice._id),
        invoiceNumber: invoice.invoiceNumber,
        corporateId: String(corporate._id),
        paymentId: String(payment._id),
      },
      callbackUrl: `${env.CORPORATE_APP_URL}/dashboard/invoices`,
    });

    return {
      payment: toPublicPayment(
        (await PaymentModel.findById(payment._id)) ?? payment,
      ),
      reference: initialized.reference,
      accessCode: initialized.access_code,
      authorizationUrl: initialized.authorization_url,
      publicKey: env.PAYSTACK_PUBLIC_KEY,
      amount: invoice.total,
      amountKobo,
      currency: invoice.currency || "NGN",
      customerEmail: ownerEmail,
      invoice: toPublicInvoice(invoice),
    };
  } catch (error) {
    await PaymentModel.findByIdAndUpdate(payment._id, {
      $set: {
        status: "failed",
        failureReason:
          error instanceof Error ? error.message : "Paystack initialize failed",
      },
    });
    throw error;
  }
}

export async function verifyCorporateInvoicePayment(
  req: Request,
  invoiceId: string,
  input: unknown,
) {
  const { corporate } = await requireCorporatePermission(req, "invoices.pay");
  const body = (input ?? {}) as { reference?: string };
  const reference = body.reference?.trim();
  if (!reference) {
    throw new AppError("Payment reference is required", 400);
  }

  const invoice = await loadInvoiceForPayment(corporate._id, invoiceId);

  const payment = await PaymentModel.findOne({
    reference,
    invoiceId: invoice._id,
    corporateId: corporate._id,
  });
  if (!payment) {
    throw new AppError("Payment not found for this invoice", 404);
  }

  if (payment.status === "succeeded" && invoice.status === "paid") {
    const { order, created } = await createCorporateOrderFromPaidInvoice({
      corporateId: corporate._id,
      actorUserId: payment.initiatedByUserId,
      invoice,
    });
    return {
      invoice: toPublicInvoice(
        (await InvoiceModel.findById(invoice._id)) ?? invoice,
      ),
      payment: toPublicPayment(payment),
      orderCreated: created,
      orderId: String(order._id),
      orderNumber: order.orderNumber,
    };
  }

  const verified = await verifyPaystackTransaction(reference);
  const channel = paystackChannel(verified.channel);
  if (verified.status !== "success") {
    await failVerifiedPayment(payment, {
      providerReference: String(verified.id ?? ""),
      verifiedAmount: fromPaystackAmountKobo(verified.amount ?? 0),
      verifiedCurrency: (verified.currency || "").toUpperCase(),
      channel,
      failureReason:
        verified.gateway_response || "Payment was not successful",
    });
    throw new AppError(
      verified.gateway_response || "Payment was not successful",
      400,
    );
  }

  return settlePaidInvoice({
    payment,
    providerReference: String(verified.id ?? ""),
    verifiedAmountKobo: verified.amount,
    verifiedCurrency: verified.currency,
    channel,
  });
}

export async function handlePaystackWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  payload: unknown,
) {
  if (!verifyPaystackWebhookSignature(rawBody, signatureHeader)) {
    throw new AppError("Invalid Paystack webhook signature", 401);
  }

  const event = payload as {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      amount?: number;
      currency?: string;
      id?: number;
      gateway_response?: string;
    };
  };

  if (event.event !== "charge.success") {
    return { handled: false, reason: "ignored_event" as const };
  }

  const reference = event.data?.reference?.trim();
  if (!reference) {
    throw new AppError("Webhook missing payment reference", 400);
  }

  const payment = await PaymentModel.findOne({ reference });
  if (!payment) {
    // Not our payment — acknowledge so Paystack stops retrying.
    return { handled: false, reason: "unknown_reference" as const };
  }

  if (isMarketplacePayment(payment)) {
    return settleMarketplacePayment(payment);
  }

  if (payment.status === "succeeded") {
    const invoice = await InvoiceModel.findById(payment.invoiceId);
    if (invoice?.status === "paid" && payment.corporateId) {
      await createCorporateOrderFromPaidInvoice({
        corporateId: payment.corporateId,
        actorUserId: payment.initiatedByUserId,
        invoice,
      });
      return { handled: true, reason: "already_settled" as const };
    }
  }

  // Re-verify with Paystack — never trust webhook body alone for amount.
  const verified = await verifyPaystackTransaction(reference);
  const channel = paystackChannel(verified.channel);
  if (verified.status !== "success") {
    await failVerifiedPayment(payment, {
      providerReference: String(verified.id ?? event.data?.id ?? ""),
      verifiedAmount: fromPaystackAmountKobo(verified.amount ?? 0),
      verifiedCurrency: (verified.currency || "").toUpperCase(),
      channel,
      failureReason:
        verified.gateway_response || "Payment was not successful",
    });
    return { handled: true, reason: "not_successful" as const };
  }

  const outcome = await attemptSettleVerifiedPayment({
    payment,
    providerReference: String(verified.id ?? event.data?.id ?? ""),
    verifiedAmountKobo: verified.amount,
    verifiedCurrency: verified.currency,
    channel,
  });

  if (!outcome.ok) {
    return { handled: true, reason: outcome.reason };
  }

  return { handled: true, reason: "settled" as const };
}

