import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { listProductUnits } from "../services/product-service.js";

export const catalogUnitsRouter = Router();

catalogUnitsRouter.get("/", (_req, res) => {
  sendData(res, { items: listProductUnits() }, "Units retrieved");
});
