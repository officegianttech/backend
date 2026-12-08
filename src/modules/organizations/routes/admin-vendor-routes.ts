import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import {
  getVendorMetrics,
  listVendors,
  parseVendorListQuery,
  reinstateVendor,
  reviewVendor,
  suspendVendor,
} from "../services/admin-vendor-service.js";

export const adminVendorRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

adminVendorRouter.get("/", async (req, res) => {
  await requirePermission(req, "vendors.read");
  const pagination = parsePagination(req.query);
  const filters = parseVendorListQuery(req.query as Record<string, unknown>);
  const data = await listVendors({ ...pagination, ...filters });
  sendData(res, data, "Vendors retrieved");
});

adminVendorRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "vendors.read");
  const data = await getVendorMetrics(req.query as Record<string, unknown>);
  sendData(res, data, "Vendor metrics retrieved");
});

adminVendorRouter.post("/:vendorId/review", async (req, res) => {
  const access = await requirePermission(req, "vendors.review");
  const data = await reviewVendor(
    idParam(req.params.vendorId),
    req.body,
    access.staff.id,
  );

  const message =
    data.status === "approved"
      ? "Vendor approved"
      : data.status === "action_required"
        ? "Changes requested"
        : "Vendor rejected";

  sendData(res, data, message);
});

adminVendorRouter.post("/:vendorId/suspend", async (req, res) => {
  const access = await requirePermission(req, "vendors.manage");
  const data = await suspendVendor(
    idParam(req.params.vendorId),
    access.staff.id,
  );
  sendData(res, data, "Vendor suspended");
});

adminVendorRouter.post("/:vendorId/reinstate", async (req, res) => {
  const access = await requirePermission(req, "vendors.manage");
  const data = await reinstateVendor(
    idParam(req.params.vendorId),
    access.staff.id,
  );
  sendData(res, data, "Vendor reinstated");
});
