import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { marketplaceOrderMoney } from "./marketplace-money.js";

describe("marketplaceOrderMoney", () => {
  it("charges VAT on subtotal and adds shipping after", () => {
    const money = marketplaceOrderMoney({
      subtotal: 100_000,
      discount: 0,
      itemCount: 2,
    });
    assert.equal(money.vat, 7_500);
    assert.equal(money.shipping, 3_000);
    assert.equal(money.total, 110_500);
  });

  it("does not add shipping to an empty cart", () => {
    const money = marketplaceOrderMoney({
      subtotal: 0,
      itemCount: 0,
    });
    assert.equal(money.shipping, 0);
    assert.equal(money.total, 0);
  });
});
