import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  getCorporateInvoice,
  getCorporateInvoiceMetrics,
  initializeCorporateInvoicePayment,
  listCorporateInvoices,
  verifyCorporateInvoicePayment,
} from "../services/corporate-invoices-service.js";

export const corporateInvoicesRouter = Router();

corporateInvoicesRouter.get("/", async (req, res) => {
  const result = await listCorporateInvoices(req);
  sendData(res, result, "Invoices retrieved");
});

corporateInvoicesRouter.get("/metrics", async (req, res) => {
  const result = await getCorporateInvoiceMetrics(req);
  sendData(res, result, "Invoice metrics retrieved");
});

corporateInvoicesRouter.get("/:invoiceId", async (req, res) => {
  const invoice = await getCorporateInvoice(req, req.params.invoiceId);
  sendData(res, invoice, "Invoice retrieved");
});

corporateInvoicesRouter.post("/:invoiceId/pay/initialize", async (req, res) => {
  const result = await initializeCorporateInvoicePayment(
    req,
    req.params.invoiceId,
  );
  sendData(res, result, "Payment initialized");
});

corporateInvoicesRouter.post("/:invoiceId/pay/verify", async (req, res) => {
  const result = await verifyCorporateInvoicePayment(
    req,
    req.params.invoiceId,
    req.body,
  );
  sendData(res, result, "Payment verified");
});
