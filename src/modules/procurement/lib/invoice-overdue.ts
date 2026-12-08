import type { InvoiceStatus } from "../models/invoice.js";

function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/** Unpaid invoices past their due calendar day (UTC). Overdue is never stored. */
export function isInvoiceOverdue(
  invoice: {
    status: InvoiceStatus | string;
    dueDate: Date;
    paidAt?: Date | null;
  },
  today = new Date(),
) {
  if (invoice.status === "paid" || invoice.paidAt || invoice.status === "cancelled") {
    return false;
  }
  const due = new Date(invoice.dueDate);
  return startOfUtcDay(due).getTime() < startOfUtcDay(today).getTime();
}

export function overdueInvoiceMongoFilter(today = new Date()) {
  return {
    status: "unpaid" as const,
    dueDate: { $lt: startOfUtcDay(today) },
  };
}
