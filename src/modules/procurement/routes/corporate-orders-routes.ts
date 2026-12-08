import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  getCorporateOrder,
  listCorporateOrders,
} from "../services/corporate-orders-service.js";

export const corporateOrdersRouter = Router();

corporateOrdersRouter.get("/", async (req, res) => {
  const result = await listCorporateOrders(req);
  sendData(res, result, "Orders retrieved");
});

corporateOrdersRouter.get("/:orderId", async (req, res) => {
  const order = await getCorporateOrder(req, req.params.orderId);
  sendData(res, order, "Order retrieved");
});
