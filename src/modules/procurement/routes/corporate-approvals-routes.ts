import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { listCorporateApprovals } from "../services/corporate-requisitions-service.js";

export const corporateApprovalsRouter = Router();

corporateApprovalsRouter.get("/", async (req, res) => {
  const result = await listCorporateApprovals(req);
  sendData(res, result, "Success");
});
