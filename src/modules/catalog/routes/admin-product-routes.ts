import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import { createFirstPartyProduct } from "../services/product-service.js";
import {
  getProductMetrics,
  listAdminProducts,
  parseProductListQuery,
  reviewProduct,
} from "../services/admin-product-service.js";

export const adminProductRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

adminProductRouter.get("/", async (req, res) => {
  await requirePermission(req, "products.read");
  const pagination = parsePagination(req.query);
  const filters = parseProductListQuery(req.query as Record<string, unknown>);
  const data = await listAdminProducts({ ...pagination, ...filters });
  sendData(res, data, "Products retrieved");
});

adminProductRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "products.read");
  const data = await getProductMetrics(req.query as Record<string, unknown>);
  sendData(res, data, "Product metrics retrieved");
});

adminProductRouter.post("/", async (req, res) => {
  await requirePermission(req, "products.manage");
  const data = await createFirstPartyProduct(req.body);
  sendData(
    res,
    data,
    data.status === "active" ? "Listing published" : "Draft saved",
    201,
  );
});

adminProductRouter.post("/:productId/review", async (req, res) => {
  const access = await requirePermission(req, "products.review");
  const data = await reviewProduct(
    idParam(req.params.productId),
    req.body,
    access.staff.id,
  );
  sendData(
    res,
    data,
    data.status === "active" ? "Listing approved" : "Listing rejected",
  );
});
