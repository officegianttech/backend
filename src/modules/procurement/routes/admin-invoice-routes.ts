import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import {
  getAdminInvoice,
  getInvoiceMetrics,
  listAdminInvoices,
  parseInvoiceListQuery,
} from "../services/admin-invoice-service.js";

export const adminInvoiceRouter = Router();

adminInvoiceRouter.get("/", async (req, res) => {
  await requirePermission(req, "invoices.read");
  const pagination = parsePagination(req.query);
  const filters = parseInvoiceListQuery(req.query as Record<string, unknown>);
  const data = await listAdminInvoices({ ...pagination, ...filters });
  sendData(res, data, "Invoices retrieved");
});

adminInvoiceRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "invoices.read");
  const data = await getInvoiceMetrics(req.query as Record<string, unknown>);
  sendData(res, data, "Invoice metrics retrieved");
});

adminInvoiceRouter.get("/:invoiceId", async (req, res) => {
  await requirePermission(req, "invoices.read");
  const data = await getAdminInvoice(req.params.invoiceId);
  sendData(res, data, "Invoice retrieved");
});
