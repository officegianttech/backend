import { randomInt } from "node:crypto";

/** Empty string key = Office Giant 1P supply allocation. */
export const OG_SUPPLY_SOURCE_KEY = "";

export type RequisitionLineLike = {
  productId: { toString(): string } | string;
  vendorId?: { toString(): string } | string | null;
  name: string;
  sku?: string | null;
  categoryName?: string | null;
  vendorName?: string | null;
  imageUrl?: string | null;
  unit: string;
  unitLabel: string;
  unitPrice: number;
  quantity: number;
};

export function supplySourceKey(
  vendorId: { toString(): string } | string | null | undefined,
) {
  if (vendorId == null || vendorId === "") return OG_SUPPLY_SOURCE_KEY;
  return String(vendorId);
}

export type StockIssue = {
  productId: string;
  name: string;
  code: "insufficient_stock" | "unavailable" | "min_order_qty";
  need: number;
  have: number;
  minOrderQty?: number;
};

export function lineId(value: { toString(): string } | string) {
  return String(value);
}

export function aggregateQtyByProductId(
  lines: RequisitionLineLike[],
): Map<string, number> {
  const qtyByProductId = new Map<string, number>();
  for (const line of lines) {
    const productId = lineId(line.productId);
    const quantity = Math.max(0, Math.round(line.quantity));
    qtyByProductId.set(
      productId,
      (qtyByProductId.get(productId) ?? 0) + quantity,
    );
  }
  return qtyByProductId;
}

export function groupLinesByVendor(
  lines: RequisitionLineLike[],
): Map<string, RequisitionLineLike[]> {
  const linesByVendor = new Map<string, RequisitionLineLike[]>();
  for (const line of lines) {
    const key = supplySourceKey(line.vendorId);
    const group = linesByVendor.get(key) ?? [];
    group.push(line);
    linesByVendor.set(key, group);
  }
  return linesByVendor;
}

export function computeLinesMoney(lines: RequisitionLineLike[]) {
  let itemCount = 0;
  let subtotal = 0;
  const normalized = lines.map((line) => {
    const quantity = Math.max(1, Math.round(line.quantity));
    const unitPrice = Math.max(0, Math.round(line.unitPrice));
    const lineTotal = quantity * unitPrice;
    itemCount += quantity;
    subtotal += lineTotal;
    return {
      productId: line.productId,
      name: line.name,
      sku: line.sku?.trim() || "",
      categoryName: line.categoryName ?? "",
      imageUrl: line.imageUrl ?? "",
      unit: line.unit,
      unitLabel: line.unitLabel,
      unitPrice,
      quantity,
      lineTotal,
      vendorId: line.vendorId,
      vendorName: line.vendorName ?? "",
    };
  });
  return { itemCount, subtotal, lines: normalized };
}

export function createOrderNumber(date = new Date()) {
  const year = date.getFullYear();
  // 1e6 space per year reduces collision pressure vs the old 9k range.
  const seq = String(randomInt(100_000, 1_000_000));
  return `OG-ORD-${year}-${seq}`;
}

export function createDeliveryCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[randomInt(0, alphabet.length)];
  }
  return code;
}

export function formatStockIssuesMessage(issues: StockIssue[]) {
  return issues
    .map((issue) => {
      if (issue.code === "min_order_qty") {
        return `${issue.name} (minimum order ${issue.minOrderQty}, requested ${issue.need})`;
      }
      if (issue.code === "unavailable") {
        return `${issue.name} is no longer available`;
      }
      return `${issue.name} (need ${issue.need}, have ${issue.have})`;
    })
    .join("; ");
}

export function classifyStockFailure(input: {
  productId: string;
  name: string;
  need: number;
  product: { status?: string; stock?: number } | null;
}): StockIssue {
  if (!input.product || input.product.status !== "active") {
    return {
      productId: input.productId,
      name: input.name,
      code: "unavailable",
      need: input.need,
      have: 0,
    };
  }
  const have = Math.max(0, Math.floor(input.product.stock ?? 0));
  return {
    productId: input.productId,
    name: input.name,
    code: "insufficient_stock",
    need: input.need,
    have,
  };
}
