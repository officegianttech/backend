import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../../identity/lib/require-staff.js";
import { createProductImageUpload } from "../services/upload-service.js";

export const adminUploadRouter = Router();

adminUploadRouter.post("/presign", async (req, res) => {
  const access = await requirePermission(req, "products.manage");
  const data = await createProductImageUpload({
    ownerKey: `office-giant/${access.staff.id}`,
    body: req.body,
  });
  sendData(res, data, "Upload URL created");
});
