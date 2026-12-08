import { Types } from "mongoose";
import {
  paginatedResult,
  type PaginatedResult,
  type PaginationInput,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { CorporateModel } from "../../organizations/models/corporate.js";
import {
  FulfillmentModel,
  type Fulfillment,
  type FulfillmentStatus,
} from "../models/fulfillment.js";
import { InvoiceModel } from "../models/invoice.js";
import {
  ORDER_BUYER_TYPES,
  ORDER_STATUSES,
  OrderModel,
  type Order,
  type OrderBuyerType,
  type OrderStatus,
} from "../models/order.js";
import {
  listDeliveriesForOrder,
  type PublicAdminDelivery,
} from "./admin-delivery-service.js";

export const ORDER_SORTS = [
  "placed-newest",
  "placed-oldest",
  "total-high",
  "total-low",
] as const;

export type OrderSort = (typeof ORDER_SORTS)[number];

export type PublicAdminOrderDeliveryAddress = {
  label: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  phone: string;
  lat: number | null;
  lng: number | null;
};

export type PublicAdminFulfillmentLine = {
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

export type PublicAdminFulfillmentRider = {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  status: string;
  eta: string;
} | null;

export type PublicAdminFulfillment = {
  id: string;
  orderId: string;
  status: FulfillmentStatus;
  vendorId: string | null;
  vendorName: string;
  lines: PublicAdminFulfillmentLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  deliveryCode: string;
  rider: PublicAdminFulfillmentRider;
  estimatedDelivery: string;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * List row for back-office.
 * Corporate workflow people (requestedBy, approvedBy) stay off this surface.
 */
export type PublicAdminOrder = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  buyerType: OrderBuyerType;
  buyer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    company: string;
  } | null;
  corporate: {
    id: string;
    businessName: string;
  } | null;
  deliveryAddress: PublicAdminOrderDeliveryAddress;
  itemCount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  vat: number;
  total: number;
  fulfillmentCount: number;
  placedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicAdminOrderDetail = PublicAdminOrder & {
  approvalNote: string;
  requisitionId: string | null;
  invoice: {
    id: string;
    invoiceNumber: string;
  } | null;
  fulfillments: PublicAdminFulfillment[];
  deliveries: PublicAdminDelivery[];
};

function toPublicDeliveryAddress(
  address: {
    label?: string | null;
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    state?: string | null;
    phone?: string | null;
    lat?: number | null;
    lng?: number | null;
  } | null | undefined,
): PublicAdminOrderDeliveryAddress {
  return {
    label: address?.label?.trim() || "",
    line1: address?.line1?.trim() || "",
    line2: address?.line2?.trim() || "",
    city: address?.city?.trim() || "",
    state: address?.state?.trim() || "",
    phone: address?.phone?.trim() || "",
    lat: typeof address?.lat === "number" ? address.lat : null,
    lng: typeof address?.lng === "number" ? address.lng : null,
  };
}

function toPublicAdminOrder(
  order: Pick<
    Order,
    | "orderNumber"
    | "status"
    | "buyerType"
    | "corporateId"
    | "itemCount"
    | "subtotal"
    | "discount"
    | "shipping"
    | "vat"
    | "total"
    | "deliveryAddress"
    | "placedAt"
    | "buyer"
  > & { id: string; createdAt: Date; updatedAt: Date },
  corporate: { id: string; businessName: string } | null,
  fulfillmentCount: number,
): PublicAdminOrder {
  const buyerName = `${order.buyer?.firstName ?? ""} ${order.buyer?.lastName ?? ""}`.trim();
  const hasBuyer = Boolean(buyerName || order.buyer?.email);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status as OrderStatus,
    buyerType: order.buyerType as OrderBuyerType,
    buyer: hasBuyer
      ? {
          firstName: order.buyer?.firstName?.trim() || "",
          lastName: order.buyer?.lastName?.trim() || "",
          email: order.buyer?.email?.trim() || "",
          phone: order.buyer?.phone?.trim() || "",
          company: order.buyer?.company?.trim() || "",
        }
      : null,
    corporate,
    deliveryAddress: toPublicDeliveryAddress(order.deliveryAddress),
    itemCount: order.itemCount,
    subtotal: order.subtotal,
    discount: order.discount,
    shipping: order.shipping,
    vat: order.vat,
    total: order.total,
    fulfillmentCount,
    placedAt: order.placedAt.toISOString(),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

function toPublicAdminFulfillment(
  doc: Fulfillment & { createdAt: Date; updatedAt: Date },
): PublicAdminFulfillment {
  const rider = doc.rider
    ? {
        id: doc.rider.id?.trim() || "",
        name: doc.rider.name?.trim() || "",
        phone: doc.rider.phone?.trim() || "",
        vehicle: doc.rider.vehicle?.trim() || "",
        plate: doc.rider.plate?.trim() || "",
        status: doc.rider.status,
        eta: doc.rider.eta?.trim() || "",
      }
    : null;

  const vendorName = doc.vendorName?.trim() || "";

  return {
    id: String(doc._id),
    orderId: String(doc.orderId),
    status: doc.status as FulfillmentStatus,
    vendorId: doc.vendorId ? String(doc.vendorId) : null,
    vendorName: vendorName || "Office Giant",
    lines: (doc.lines ?? []).map((line) => ({
      productId: String(line.productId),
      name: line.name,
      sku: line.sku?.trim() || "",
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
    deliveryCode: doc.deliveryCode,
    rider,
    estimatedDelivery: doc.estimatedDelivery ?? "",
    receivedAt: doc.receivedAt ? doc.receivedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export type ListAdminOrdersInput = PaginationInput & {
  status?: OrderStatus;
  buyerType?: OrderBuyerType;
  sort?: OrderSort;
  q?: string;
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

function orderSort(sort: OrderSort = "placed-newest"): Record<string, 1 | -1> {
  switch (sort) {
    case "placed-oldest":
      return { placedAt: 1 };
    case "total-high":
      return { total: -1 };
    case "total-low":
      return { total: 1 };
    case "placed-newest":
    default:
      return { placedAt: -1 };
  }
}

function buildOrderListFilter(
  input: Pick<
    ListAdminOrdersInput,
    "status" | "buyerType" | "q" | "from" | "toExclusive"
  >,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (input.status) filter.status = input.status;
  if (input.buyerType) filter.buyerType = input.buyerType;

  if (input.from || input.toExclusive) {
    filter.placedAt = {
      ...(input.from ? { $gte: input.from } : {}),
      ...(input.toExclusive ? { $lt: input.toExclusive } : {}),
    };
  }

  const term = input.q?.trim();
  if (term) {
    const pattern = escapeRegex(term);
    filter.$or = [
      { orderNumber: { $regex: pattern, $options: "i" } },
      { "deliveryAddress.city": { $regex: pattern, $options: "i" } },
      { "deliveryAddress.state": { $regex: pattern, $options: "i" } },
      { "deliveryAddress.phone": { $regex: pattern, $options: "i" } },
    ];
  }

  return filter;
}

export function parseOrderListQuery(query: Record<string, unknown>) {
  const statusValue =
    typeof query.status === "string" ? query.status : undefined;
  const buyerTypeValue =
    typeof query.buyerType === "string" ? query.buyerType : undefined;
  const sortValue = typeof query.sort === "string" ? query.sort : undefined;
  const searchValue = typeof query.q === "string" ? query.q : undefined;

  const status =
    statusValue &&
    (ORDER_STATUSES as readonly string[]).includes(statusValue)
      ? (statusValue as OrderStatus)
      : undefined;
  const buyerType =
    buyerTypeValue &&
    (ORDER_BUYER_TYPES as readonly string[]).includes(buyerTypeValue)
      ? (buyerTypeValue as OrderBuyerType)
      : undefined;
  const sort =
    sortValue && (ORDER_SORTS as readonly string[]).includes(sortValue)
      ? (sortValue as OrderSort)
      : undefined;

  const from = parseUtcDayStart(query.from);
  const toDay = parseUtcDayStart(query.to);
  const toExclusive = toDay ? addUtcDays(toDay, 1) : undefined;

  return {
    status,
    buyerType,
    sort,
    q: searchValue?.trim() || undefined,
    from: from ?? undefined,
    toExclusive,
  };
}

export async function listAdminOrders(
  input: ListAdminOrdersInput,
): Promise<PaginatedResult<PublicAdminOrder>> {
  const filter = buildOrderListFilter(input);

  const [total, orders] = await Promise.all([
    OrderModel.countDocuments(filter),
    OrderModel.find(filter)
      .sort(orderSort(input.sort))
      .skip(input.skip)
      .limit(input.limit)
      .select(
        "orderNumber status buyerType buyer corporateId itemCount subtotal discount shipping vat total deliveryAddress placedAt createdAt updatedAt",
      ),
  ]);

  const orderIds = orders.map((order) => order._id as Types.ObjectId);
  const corporateIds = [
    ...new Set(
      orders
        .map((order) => order.corporateId?.toString())
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [fulfillmentCounts, corporates] = await Promise.all([
    orderIds.length === 0
      ? Promise.resolve([] as Array<{ _id: Types.ObjectId; count: number }>)
      : FulfillmentModel.aggregate<{ _id: Types.ObjectId; count: number }>([
          { $match: { orderId: { $in: orderIds } } },
          { $group: { _id: "$orderId", count: { $sum: 1 } } },
        ]),
    corporateIds.length === 0
      ? Promise.resolve([])
      : CorporateModel.find({ _id: { $in: corporateIds } }).select(
          "businessName",
        ),
  ]);

  const countByOrderId = new Map(
    fulfillmentCounts.map((row) => [String(row._id), row.count] as const),
  );
  const corporateById = new Map(
    corporates.map(
      (corporate) =>
        [corporate.id, corporate.businessName] as const,
    ),
  );

  const items = orders.map((order) => {
    const corporateId = order.corporateId?.toString() ?? null;
    const corporate =
      corporateId && corporateById.has(corporateId)
        ? {
            id: corporateId,
            businessName: corporateById.get(corporateId)!,
          }
        : null;

    return toPublicAdminOrder(
      order,
      corporate,
      countByOrderId.get(order.id) ?? 0,
    );
  });

  return paginatedResult(items, total, input.page, input.limit);
}

export async function getAdminOrder(
  orderId: string,
): Promise<PublicAdminOrderDetail> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError("Order not found", 404);
  }

  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  const [fulfillments, corporate, invoice, deliveries] = await Promise.all([
    FulfillmentModel.find({ orderId: order._id }).sort({ createdAt: 1 }),
    order.corporateId
      ? CorporateModel.findById(order.corporateId).select("businessName")
      : Promise.resolve(null),
    InvoiceModel.findOne({ orderId: order._id }).select("invoiceNumber"),
    listDeliveriesForOrder(order._id),
  ]);

  const publicFulfillments = fulfillments.map((doc) =>
    toPublicAdminFulfillment(doc),
  );

  return {
    ...toPublicAdminOrder(
      order,
      corporate
        ? { id: corporate.id, businessName: corporate.businessName }
        : null,
      publicFulfillments.length,
    ),
    approvalNote: order.approvalNote?.trim() || "",
    requisitionId: order.requisitionId ? String(order.requisitionId) : null,
    invoice: invoice
      ? { id: invoice.id, invoiceNumber: invoice.invoiceNumber }
      : null,
    fulfillments: publicFulfillments,
    deliveries,
  };
}

export type OrderMetricsTrend = "up" | "down" | "flat";

export type OrderMetricsSeriesPoint = {
  date: string;
  value: number;
};

export type OrderMetricsBucket = {
  count: number;
  changePercent: number;
  trend: OrderMetricsTrend;
  series: OrderMetricsSeriesPoint[];
};

export type AdminOrderMetrics = {
  all: OrderMetricsBucket;
  processing: OrderMetricsBucket;
  partiallyFulfilled: OrderMetricsBucket;
  fulfilled: OrderMetricsBucket;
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
  const series: OrderMetricsSeriesPoint[] = [];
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
  series: OrderMetricsSeriesPoint[],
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
): Pick<OrderMetricsBucket, "changePercent" | "trend"> {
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
  series: OrderMetricsSeriesPoint[],
): OrderMetricsBucket {
  return {
    count,
    series,
    ...resolveMetricsTrend(current, prior),
  };
}

function facetCount(rows: Array<{ count: number }> | undefined) {
  return rows?.[0]?.count ?? 0;
}

function parsePlacedDateRange(query: Record<string, unknown>) {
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
 * Snapshot counts + MoM placed activity + daily sparklines.
 * Totals are current order portfolio (optionally scoped by placedAt from/to).
 */
export async function getOrderMetrics(
  query: Record<string, unknown> = {},
): Promise<AdminOrderMetrics> {
  const today = startOfUtcDay(new Date());
  const placedRange = parsePlacedDateRange(query);

  const currentStart =
    placedRange?.start ?? addUtcDays(today, -(METRICS_SERIES_DAYS - 1));
  const currentEndExclusive =
    placedRange?.endExclusive ?? addUtcDays(today, 1);
  const seriesDayCount = daysBetweenUtc(currentStart, currentEndExclusive);

  const thisMonthStart = startOfUtcMonth(today);
  const lastMonthStart = addUtcMonths(thisMonthStart, -1);
  const nextMonthStart = addUtcMonths(thisMonthStart, 1);

  const compareStart = placedRange
    ? addUtcDays(currentStart, -seriesDayCount)
    : lastMonthStart;
  const compareEndExclusive = placedRange ? currentStart : thisMonthStart;
  const activityStart = placedRange ? currentStart : thisMonthStart;
  const activityEndExclusive = placedRange
    ? currentEndExclusive
    : nextMonthStart;

  const snapshotMatch = placedRange
    ? {
        placedAt: {
          $gte: placedRange.start,
          $lt: placedRange.endExclusive,
        },
      }
    : {};

  const [result, seriesDocs] = await Promise.all([
    OrderModel.aggregate<{
      byStatus: Array<{ _id: string; count: number }>;
      placedCurrent: Array<{ count: number }>;
      placedPrior: Array<{ count: number }>;
      processingCurrent: Array<{ count: number }>;
      processingPrior: Array<{ count: number }>;
      partialCurrent: Array<{ count: number }>;
      partialPrior: Array<{ count: number }>;
      fulfilledCurrent: Array<{ count: number }>;
      fulfilledPrior: Array<{ count: number }>;
    }>([
      {
        $facet: {
          byStatus: [
            ...(Object.keys(snapshotMatch).length > 0
              ? [{ $match: snapshotMatch }]
              : []),
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          placedCurrent: [
            {
              $match: {
                placedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          placedPrior: [
            {
              $match: {
                placedAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          processingCurrent: [
            {
              $match: {
                status: "processing",
                placedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          processingPrior: [
            {
              $match: {
                status: "processing",
                placedAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          partialCurrent: [
            {
              $match: {
                status: "partially_fulfilled",
                placedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          partialPrior: [
            {
              $match: {
                status: "partially_fulfilled",
                placedAt: {
                  $gte: compareStart,
                  $lt: compareEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          fulfilledCurrent: [
            {
              $match: {
                status: "fulfilled",
                placedAt: {
                  $gte: activityStart,
                  $lt: activityEndExclusive,
                },
              },
            },
            { $count: "count" },
          ],
          fulfilledPrior: [
            {
              $match: {
                status: "fulfilled",
                placedAt: {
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
    OrderModel.find({
      placedAt: { $gte: currentStart, $lt: currentEndExclusive },
    })
      .select("status placedAt")
      .lean(),
  ]);

  const allSeries = emptySeries(currentStart, seriesDayCount);
  const processingSeries = emptySeries(currentStart, seriesDayCount);
  const partialSeries = emptySeries(currentStart, seriesDayCount);
  const fulfilledSeries = emptySeries(currentStart, seriesDayCount);
  const indexByDate = new Map(
    allSeries.map((point, index) => [point.date, index]),
  );

  for (const doc of seriesDocs) {
    bumpSeriesValue(indexByDate, allSeries, doc.placedAt);
    if (doc.status === "processing") {
      bumpSeriesValue(indexByDate, processingSeries, doc.placedAt);
    }
    if (doc.status === "partially_fulfilled") {
      bumpSeriesValue(indexByDate, partialSeries, doc.placedAt);
    }
    if (doc.status === "fulfilled") {
      bumpSeriesValue(indexByDate, fulfilledSeries, doc.placedAt);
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
      facetCount(result?.placedCurrent),
      facetCount(result?.placedPrior),
      allSeries,
    ),
    processing: buildMetricsBucket(
      byStatus.processing ?? 0,
      facetCount(result?.processingCurrent),
      facetCount(result?.processingPrior),
      processingSeries,
    ),
    partiallyFulfilled: buildMetricsBucket(
      byStatus.partially_fulfilled ?? 0,
      facetCount(result?.partialCurrent),
      facetCount(result?.partialPrior),
      partialSeries,
    ),
    fulfilled: buildMetricsBucket(
      byStatus.fulfilled ?? 0,
      facetCount(result?.fulfilledCurrent),
      facetCount(result?.fulfilledPrior),
      fulfilledSeries,
    ),
  };
}
