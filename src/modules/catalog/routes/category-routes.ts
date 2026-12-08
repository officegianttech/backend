import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { listCategoryTree } from "../services/category-service.js";

export const categoryRouter = Router();

categoryRouter.get("/", async (_req, res) => {
  const tree = await listCategoryTree();
  sendData(res, { groups: tree }, "Categories retrieved");
});
