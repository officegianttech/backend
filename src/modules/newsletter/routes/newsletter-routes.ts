import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { subscribeNewsletter } from "../services/newsletter-service.js";

export const newsletterRouter = Router();

newsletterRouter.post("/", async (req, res) => {
  const data = await subscribeNewsletter(req.body, {
    ip: req.ip ?? req.socket.remoteAddress ?? "",
    userAgent: req.get("user-agent") ?? "",
  });
  sendData(res, data, "You're on the list", 201);
});
