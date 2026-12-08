import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import { createAdminDelivery } from "../services/admin-delivery-service.js";
import {
  getAdminOrder,
  getOrderMetrics,
  listAdminOrders,
  parseOrderListQuery,
} from "../services/admin-order-service.js";

export const adminOrderRouter = Router();

adminOrderRouter.get("/", async (req, res) => {
  await requirePermission(req, "orders.read");
  const pagination = parsePagination(req.query);
  const filters = parseOrderListQuery(req.query as Record<string, unknown>);
  const data = await listAdminOrders({ ...pagination, ...filters });
  sendData(res, data, "Orders retrieved");
});

adminOrderRouter.get("/metrics", async (req, res) => {
  await requirePermission(req, "orders.read");
  const data = await getOrderMetrics(req.query as Record<string, unknown>);
  sendData(res, data, "Order metrics retrieved");
});

adminOrderRouter.get("/:orderId", async (req, res) => {
  await requirePermission(req, "orders.read");
  const data = await getAdminOrder(req.params.orderId);
  sendData(res, data, "Order retrieved");
});

adminOrderRouter.post("/:orderId/deliveries", async (req, res) => {
  await requirePermission(req, "orders.manage");
  const data = await createAdminDelivery(req.params.orderId, req.body);
  sendData(res, data, "Delivery batch created", 201);
});
