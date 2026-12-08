import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  createCorporateRequisitionAttachment,
  deleteCorporateRequisitionAttachment,
  downloadCorporateRequisitionAttachment,
  listCorporateRequisitionAttachments,
  presignCorporateRequisitionAttachment,
} from "../services/corporate-requisition-attachments-service.js";
import {
  approveCorporateRequisition,
  createCorporateRequisition,
  deleteCorporateRequisition,
  getCorporateRequisition,
  listCorporateRequisitionActivity,
  listCorporateRequisitions,
  rejectCorporateRequisition,
  removeCorporateRequisitionLine,
  submitCorporateRequisition,
  updateCorporateRequisition,
  updateCorporateRequisitionLine,
  upsertCorporateRequisitionLine,
} from "../services/corporate-requisitions-service.js";

export const corporateRequisitionsRouter = Router();

corporateRequisitionsRouter.get("/", async (req, res) => {
  const result = await listCorporateRequisitions(req);
  sendData(res, result, "Success");
});

corporateRequisitionsRouter.post("/", async (req, res) => {
  const requisition = await createCorporateRequisition(req, req.body);
  sendData(res, requisition, "Requisition created", 201);
});

corporateRequisitionsRouter.get("/:requisitionId", async (req, res) => {
  const requisition = await getCorporateRequisition(
    req,
    req.params.requisitionId,
  );
  sendData(res, requisition, "Success");
});

corporateRequisitionsRouter.get(
  "/:requisitionId/activity",
  async (req, res) => {
    const activity = await listCorporateRequisitionActivity(
      req,
      req.params.requisitionId,
    );
    sendData(res, activity, "Success");
  },
);

corporateRequisitionsRouter.get(
  "/:requisitionId/attachments",
  async (req, res) => {
    const attachments = await listCorporateRequisitionAttachments(
      req,
      req.params.requisitionId,
    );
    sendData(res, attachments, "Success");
  },
);

corporateRequisitionsRouter.post(
  "/:requisitionId/attachments/presign",
  async (req, res) => {
    const upload = await presignCorporateRequisitionAttachment(
      req,
      req.params.requisitionId,
      req.body,
    );
    sendData(res, upload, "Upload URL created");
  },
);

corporateRequisitionsRouter.post(
  "/:requisitionId/attachments",
  async (req, res) => {
    const attachment = await createCorporateRequisitionAttachment(
      req,
      req.params.requisitionId,
      req.body,
    );
    sendData(res, attachment, "Attachment added", 201);
  },
);

corporateRequisitionsRouter.get(
  "/:requisitionId/attachments/:attachmentId/download",
  async (req, res) => {
    const disposition =
      req.query.disposition === "inline" ? "inline" : "attachment";
    const download = await downloadCorporateRequisitionAttachment(
      req,
      req.params.requisitionId,
      req.params.attachmentId,
      disposition,
    );
    sendData(res, download, "Success");
  },
);

corporateRequisitionsRouter.delete(
  "/:requisitionId/attachments/:attachmentId",
  async (req, res) => {
    const result = await deleteCorporateRequisitionAttachment(
      req,
      req.params.requisitionId,
      req.params.attachmentId,
    );
    sendData(res, result, "Attachment removed");
  },
);

corporateRequisitionsRouter.patch("/:requisitionId", async (req, res) => {
  const requisition = await updateCorporateRequisition(
    req,
    req.params.requisitionId,
    req.body,
  );
  sendData(res, requisition, "Requisition updated");
});

corporateRequisitionsRouter.delete("/:requisitionId", async (req, res) => {
  const result = await deleteCorporateRequisition(
    req,
    req.params.requisitionId,
  );
  sendData(res, result, "Requisition deleted");
});

corporateRequisitionsRouter.post(
  "/:requisitionId/lines",
  async (req, res) => {
    const requisition = await upsertCorporateRequisitionLine(
      req,
      req.params.requisitionId,
      req.body,
    );
    sendData(res, requisition, "Line saved");
  },
);

corporateRequisitionsRouter.patch(
  "/:requisitionId/lines/:productId",
  async (req, res) => {
    const requisition = await updateCorporateRequisitionLine(
      req,
      req.params.requisitionId,
      req.params.productId,
      req.body,
    );
    sendData(res, requisition, "Line updated");
  },
);

corporateRequisitionsRouter.delete(
  "/:requisitionId/lines/:productId",
  async (req, res) => {
    const requisition = await removeCorporateRequisitionLine(
      req,
      req.params.requisitionId,
      req.params.productId,
    );
    sendData(res, requisition, "Line removed");
  },
);

corporateRequisitionsRouter.post(
  "/:requisitionId/submit",
  async (req, res) => {
    const requisition = await submitCorporateRequisition(
      req,
      req.params.requisitionId,
    );
    sendData(res, requisition, "Requisition submitted");
  },
);

corporateRequisitionsRouter.post(
  "/:requisitionId/approve",
  async (req, res) => {
    const result = await approveCorporateRequisition(
      req,
      req.params.requisitionId,
      req.body,
    );
    sendData(res, result, "Requisition approved and invoice issued");
  },
);

corporateRequisitionsRouter.post(
  "/:requisitionId/reject",
  async (req, res) => {
    const requisition = await rejectCorporateRequisition(
      req,
      req.params.requisitionId,
      req.body,
    );
    sendData(res, requisition, "Requisition rejected");
  },
);
