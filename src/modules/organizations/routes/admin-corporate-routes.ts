import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import {
  getCorporate,
  getCorporateMetrics,
  listCorporates,
  parseCorporateListQuery,
  reinstateCorporate,
  suspendCorporate,
} from "../services/admin-corporate-service.js";

export const adminCorporateRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0]! : value;
}

adminCorporateRouter.get("/", async (req, res) => {
  await requirePermission(req, "corporates.read");
  const pagination = parsePagination(req.query);
  const filters = parseCorporateListQuery(
    req.query as Record<string, unknown>,
  );
  const data = await listCorporates({ ...pagination, ...filters });
  sendData(res, data, "Corporates retrieved");
});

adminCorporateRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "corporates.read");
  const data = await getCorporateMetrics(
    req.query as Record<string, unknown>,
  );
  sendData(res, data, "Corporate metrics retrieved");
});

adminCorporateRouter.get("/:corporateId", async (req, res) => {
  await requirePermission(req, "corporates.read");
  const data = await getCorporate(idParam(req.params.corporateId));
  sendData(res, data, "Corporate retrieved");
});

adminCorporateRouter.post("/:corporateId/suspend", async (req, res) => {
  await requirePermission(req, "corporates.manage");
  const data = await suspendCorporate(idParam(req.params.corporateId));
  sendData(res, data, "Corporate suspended");
});

adminCorporateRouter.post("/:corporateId/reinstate", async (req, res) => {
  await requirePermission(req, "corporates.manage");
  const data = await reinstateCorporate(idParam(req.params.corporateId));
  sendData(res, data, "Corporate reinstated");
});
