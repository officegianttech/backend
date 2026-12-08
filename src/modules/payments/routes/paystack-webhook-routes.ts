import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { handlePaystackWebhook } from "../../procurement/services/corporate-invoices-service.js";

export const paystackWebhookRouter = Router();

paystackWebhookRouter.post("/", async (req, res) => {
  const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
  if (!rawBody) {
    res.status(400).json({
      success: false,
      message: "Missing raw body for webhook verification",
    });
    return;
  }

  const result = await handlePaystackWebhook(
    rawBody,
    req.header("x-paystack-signature") ?? undefined,
    req.body,
  );
  sendData(res, result, "Webhook processed");
});
