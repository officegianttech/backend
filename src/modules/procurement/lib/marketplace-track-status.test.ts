import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deriveMarketplaceTrackStatus,
  paidByLabel,
} from "./marketplace-track-status.js";

const placedAt = new Date("2026-12-12T10:00:00.000Z");
const settledAt = new Date("2026-12-12T10:04:00.000Z");

function delivery(
  status: string,
  createdAt: string,
  updatedAt: string,
) {
  return {
    status,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
  };
}

describe("paidByLabel", () => {
  it("maps known Paystack channels", () => {
    assert.equal(paidByLabel("card"), "Card");
    assert.equal(paidByLabel("bank_transfer"), "Bank transfer");
  });

  it("returns empty when channel is missing", () => {
    assert.equal(paidByLabel(""), "");
    assert.equal(paidByLabel(null), "");
  });
});

describe("deriveMarketplaceTrackStatus", () => {
  it("is processing when there are no deliveries", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "processing",
      placedAt,
      settledAt,
      deliveries: [],
    });
    assert.equal(result.currentStatus, "processing");
    assert.equal(result.steps[0]?.state, "done");
    assert.equal(result.steps[1]?.state, "current");
    assert.equal(result.steps[2]?.state, "upcoming");
    assert.equal(result.steps[3]?.state, "upcoming");
    assert.equal(result.steps[0]?.at, settledAt.toISOString());
  });

  it("stays processing while deliveries are only packed or accepted", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "processing",
      placedAt,
      settledAt,
      deliveries: [
        delivery(
          "packed",
          "2026-12-12T12:00:00.000Z",
          "2026-12-12T12:00:00.000Z",
        ),
        delivery(
          "accepted",
          "2026-12-12T13:00:00.000Z",
          "2026-12-12T13:30:00.000Z",
        ),
      ],
    });
    assert.equal(result.currentStatus, "processing");
    assert.equal(result.steps[1]?.at, "2026-12-12T12:00:00.000Z");
    assert.equal(result.steps[2]?.state, "upcoming");
  });

  it("is dispatched when any delivery is out for delivery", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "processing",
      placedAt,
      settledAt,
      deliveries: [
        delivery(
          "out_for_delivery",
          "2026-12-13T07:00:00.000Z",
          "2026-12-13T08:15:00.000Z",
        ),
      ],
    });
    assert.equal(result.currentStatus, "dispatched");
    assert.equal(result.steps[1]?.state, "done");
    assert.equal(result.steps[2]?.state, "current");
    assert.equal(result.steps[2]?.at, "2026-12-13T08:15:00.000Z");
    assert.equal(result.steps[3]?.state, "upcoming");
  });

  it("stays dispatched when some deliveries are delivered and another is still out", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "partially_fulfilled",
      placedAt,
      settledAt,
      deliveries: [
        delivery(
          "delivered",
          "2026-12-13T07:00:00.000Z",
          "2026-12-13T16:00:00.000Z",
        ),
        delivery(
          "out_for_delivery",
          "2026-12-14T07:00:00.000Z",
          "2026-12-14T09:00:00.000Z",
        ),
      ],
    });
    assert.equal(result.currentStatus, "dispatched");
    assert.equal(result.steps[3]?.state, "upcoming");
    assert.equal(result.steps[3]?.at, null);
  });

  it("is delivered only when every active delivery is delivered", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "fulfilled",
      placedAt,
      settledAt,
      deliveries: [
        delivery(
          "delivered",
          "2026-12-13T07:00:00.000Z",
          "2026-12-13T16:00:00.000Z",
        ),
        delivery(
          "cancelled",
          "2026-12-13T07:00:00.000Z",
          "2026-12-13T08:00:00.000Z",
        ),
      ],
    });
    assert.equal(result.currentStatus, "delivered");
    assert.equal(result.steps[2]?.state, "done");
    assert.equal(result.steps[3]?.state, "done");
    assert.equal(result.steps[3]?.at, "2026-12-13T16:00:00.000Z");
  });

  it("marks cancelled orders without advancing last-mile steps", () => {
    const result = deriveMarketplaceTrackStatus({
      orderStatus: "cancelled",
      placedAt,
      settledAt,
      deliveries: [
        delivery(
          "out_for_delivery",
          "2026-12-13T07:00:00.000Z",
          "2026-12-13T08:15:00.000Z",
        ),
      ],
    });
    assert.equal(result.currentStatus, "cancelled");
    assert.equal(result.steps[0]?.state, "done");
    assert.equal(result.steps[1]?.state, "upcoming");
    assert.equal(result.steps[2]?.state, "upcoming");
  });
});
