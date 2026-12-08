import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isInvoiceOverdue,
  overdueInvoiceMongoFilter,
} from "./invoice-overdue.js";

describe("isInvoiceOverdue", () => {
  it("is true when unpaid and due date is before today UTC", () => {
    const overdue = isInvoiceOverdue(
      {
        status: "unpaid",
        dueDate: new Date("2026-01-01T23:59:59.000Z"),
        paidAt: null,
      },
      new Date("2026-01-02T00:00:00.000Z"),
    );
    assert.equal(overdue, true);
  });

  it("is false on the due date itself", () => {
    const overdue = isInvoiceOverdue(
      {
        status: "unpaid",
        dueDate: new Date("2026-01-02T18:00:00.000Z"),
        paidAt: null,
      },
      new Date("2026-01-02T00:00:00.000Z"),
    );
    assert.equal(overdue, false);
  });

  it("is false when paid or cancelled", () => {
    const today = new Date("2026-01-10T00:00:00.000Z");
    const dueDate = new Date("2026-01-01T00:00:00.000Z");
    assert.equal(
      isInvoiceOverdue({ status: "paid", dueDate, paidAt: today }, today),
      false,
    );
    assert.equal(
      isInvoiceOverdue({ status: "cancelled", dueDate, paidAt: null }, today),
      false,
    );
  });
});

describe("overdueInvoiceMongoFilter", () => {
  it("matches unpaid invoices due before the start of today UTC", () => {
    const filter = overdueInvoiceMongoFilter(
      new Date("2026-01-15T12:00:00.000Z"),
    );
    assert.equal(filter.status, "unpaid");
    assert.deepEqual(filter.dueDate, {
      $lt: new Date("2026-01-15T00:00:00.000Z"),
    });
  });
});
