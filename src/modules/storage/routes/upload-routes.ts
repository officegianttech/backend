import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { requireVendor } from "../../identity/lib/require-vendor.js";
import { createProductImageUpload } from "../services/upload-service.js";

export const uploadRouter = Router();

uploadRouter.post("/presign", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await createProductImageUpload({
    ownerKey: vendor.id,
    body: req.body,
  });
  sendData(res, data, "Upload URL created");
});
