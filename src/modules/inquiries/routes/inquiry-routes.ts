import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { createInquiry } from "../services/inquiry-service.js";

export const inquiryRouter = Router();

inquiryRouter.post("/", async (req, res) => {
  const data = await createInquiry(req.body, {
    ip: req.ip ?? req.socket.remoteAddress ?? "",
    userAgent: req.get("user-agent") ?? "",
  });
  sendData(res, data, "Inquiry received", 201);
});
