import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allocatedQtyByLine,
  deliveryLineKey,
  remainingQty,
} from "./delivery-allocation.js";

describe("allocatedQtyByLine", () => {
  it("sums active batches and ignores cancelled", () => {
    const allocated = allocatedQtyByLine([
      {
        status: "packed",
        lines: [
          { fulfillmentId: "f1", productId: "p1", quantity: 2 },
          { fulfillmentId: "f1", productId: "p2", quantity: 1 },
        ],
      },
      {
        status: "cancelled",
        lines: [{ fulfillmentId: "f1", productId: "p1", quantity: 9 }],
      },
      {
        status: "out_for_delivery",
        lines: [{ fulfillmentId: "f1", productId: "p1", quantity: 1 }],
      },
    ]);

    assert.equal(allocated.get(deliveryLineKey("f1", "p1")), 3);
    assert.equal(allocated.get(deliveryLineKey("f1", "p2")), 1);
  });
});

describe("remainingQty", () => {
  it("never goes below zero", () => {
    assert.equal(remainingQty(5, 2), 3);
    assert.equal(remainingQty(2, 5), 0);
  });
});
