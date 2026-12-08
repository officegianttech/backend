import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import {
  getCategoryMetrics,
  listAdminCategories,
  parseCategoryListQuery,
  updateCategoryStatus,
} from "../services/admin-category-service.js";

export const adminCategoryRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

adminCategoryRouter.get("/", async (req, res) => {
  await requirePermission(req, "categories.read");
  const pagination = parsePagination(req.query);
  const filters = parseCategoryListQuery(req.query as Record<string, unknown>);
  const data = await listAdminCategories({ ...pagination, ...filters });
  sendData(res, data, "Categories retrieved");
});

adminCategoryRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "categories.read");
  const data = await getCategoryMetrics(req.query as Record<string, unknown>);
  sendData(res, data, "Category metrics retrieved");
});

adminCategoryRouter.patch("/:categoryId/status", async (req, res) => {
  await requirePermission(req, "categories.manage");
  const data = await updateCategoryStatus(
    idParam(req.params.categoryId),
    req.body,
  );
  sendData(
    res,
    data,
    data.status === "active" ? "Category activated" : "Category deactivated",
  );
});
