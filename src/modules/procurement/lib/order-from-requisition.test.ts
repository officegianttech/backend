import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aggregateQtyByProductId,
  classifyStockFailure,
  computeLinesMoney,
  createOrderNumber,
  formatStockIssuesMessage,
  groupLinesByVendor,
} from "./order-from-requisition.js";

const line = (
  overrides: Partial<{
    productId: string;
    vendorId: string;
    name: string;
    unitPrice: number;
    quantity: number;
  }> = {},
) => ({
  productId: overrides.productId ?? "p1",
  vendorId: overrides.vendorId ?? "v1",
  name: overrides.name ?? "Item",
  unit: "each",
  unitLabel: "Each",
  unitPrice: overrides.unitPrice ?? 100,
  quantity: overrides.quantity ?? 1,
  sku: "",
  categoryName: "",
  vendorName: "",
  imageUrl: "",
});

describe("aggregateQtyByProductId", () => {
  it("sums quantities for the same product across lines", () => {
    const qty = aggregateQtyByProductId([
      line({ productId: "p1", quantity: 2 }),
      line({ productId: "p1", quantity: 3 }),
      line({ productId: "p2", quantity: 1 }),
    ]);
    assert.equal(qty.get("p1"), 5);
    assert.equal(qty.get("p2"), 1);
  });
});

describe("groupLinesByVendor", () => {
  it("partitions lines by supply source, including OG 1P", () => {
    const groups = groupLinesByVendor([
      line({ vendorId: "v1", productId: "p1" }),
      line({ vendorId: "v2", productId: "p2" }),
      line({ vendorId: "v1", productId: "p3" }),
      { ...line({ productId: "p4" }), vendorId: null },
    ]);
    assert.equal(groups.get("v1")?.length, 2);
    assert.equal(groups.get("v2")?.length, 1);
    assert.equal(groups.get("")?.length, 1);
  });
});

describe("computeLinesMoney", () => {
  it("computes itemCount and subtotal from snapshots", () => {
    const money = computeLinesMoney([
      line({ quantity: 2, unitPrice: 150 }),
      line({ quantity: 1, unitPrice: 50 }),
    ]);
    assert.equal(money.itemCount, 3);
    assert.equal(money.subtotal, 350);
    assert.equal(money.lines[0]?.lineTotal, 300);
  });

  it("keeps order total equal to sum of per-vendor subtotals", () => {
    const lines = [
      line({ vendorId: "v1", quantity: 2, unitPrice: 100 }),
      line({ vendorId: "v2", quantity: 3, unitPrice: 40 }),
    ];
    const orderMoney = computeLinesMoney(lines);
    const byVendor = groupLinesByVendor(lines);
    let fulfillmentSum = 0;
    for (const vendorLines of byVendor.values()) {
      fulfillmentSum += computeLinesMoney(vendorLines).subtotal;
    }
    assert.equal(orderMoney.subtotal, fulfillmentSum);
  });
});

describe("classifyStockFailure", () => {
  it("marks inactive products as unavailable", () => {
    const issue = classifyStockFailure({
      productId: "p1",
      name: "Chair",
      need: 2,
      product: { status: "inactive", stock: 10 },
    });
    assert.equal(issue.code, "unavailable");
  });

  it("marks short stock as insufficient_stock", () => {
    const issue = classifyStockFailure({
      productId: "p1",
      name: "Chair",
      need: 5,
      product: { status: "active", stock: 2 },
    });
    assert.equal(issue.code, "insufficient_stock");
    assert.equal(issue.have, 2);
  });
});

describe("formatStockIssuesMessage", () => {
  it("formats structured issues for API messages", () => {
    const message = formatStockIssuesMessage([
      {
        productId: "p1",
        name: "Chair",
        code: "insufficient_stock",
        need: 5,
        have: 2,
      },
      {
        productId: "p2",
        name: "Desk",
        code: "unavailable",
        need: 1,
        have: 0,
      },
    ]);
    assert.match(message, /Chair \(need 5, have 2\)/);
    assert.match(message, /Desk is no longer available/);
  });
});

describe("createOrderNumber", () => {
  it("uses a wide yearly sequence space", () => {
    const number = createOrderNumber(new Date("2026-01-15T00:00:00.000Z"));
    assert.match(number, /^OG-ORD-2026-\d{6}$/);
  });
});
