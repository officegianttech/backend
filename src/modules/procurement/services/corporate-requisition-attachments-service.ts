import type { Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { recordAuditEvent } from "../../audit/services/audit-service.js";
import { UserModel } from "../../identity/models/user.js";
import { requireCorporatePermission } from "../../organizations/lib/require-corporate-permission.js";
import {
  createPresignedGetUrl,
  deleteObject,
} from "../../storage/lib/s3.js";
import {
  ALLOWED_REQUISITION_ATTACHMENT_TYPES,
  MAX_REQUISITION_ATTACHMENT_BYTES,
  createRequisitionAttachmentUpload,
  requisitionAttachmentKeyPrefix,
} from "../../storage/services/upload-service.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { RequisitionAttachmentModel } from "../models/requisition-attachment.js";
import { RequisitionModel } from "../models/requisition.js";

const createAttachmentSchema = z.object({
  key: z.string().trim().min(1).max(500),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(ALLOWED_REQUISITION_ATTACHMENT_TYPES),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_REQUISITION_ATTACHMENT_BYTES, "File must be 10MB or smaller"),
});

type PublicUploader = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type PublicRequisitionAttachment = {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedBy: PublicUploader | null;
  createdAt: string;
};

async function findRequisitionOrThrow(
  corporateId: Types.ObjectId,
  requisitionId: string,
) {
  if (!Types.ObjectId.isValid(requisitionId)) {
    throw new AppError("Requisition not found", 404);
  }

  const requisition = await RequisitionModel.findOne({
    _id: requisitionId,
    corporateId,
  });

  if (!requisition) {
    throw new AppError("Requisition not found", 404);
  }

  return requisition;
}

function assertDraft(status: string) {
  if (status !== "draft") {
    throw new AppError("Only draft requisitions can change attachments", 400);
  }
}

async function loadUploadersByUserId(
  userIds: string[],
): Promise<Map<string, PublicUploader>> {
  const uniqueIds = [...new Set(userIds.filter((id) => Types.ObjectId.isValid(id)))];
  const people = new Map<string, PublicUploader>();
  if (uniqueIds.length === 0) return people;

  const users = await UserModel.find({ _id: { $in: uniqueIds } }).select(
    "firstName lastName email",
  );

  for (const user of users) {
    people.set(String(user._id), {
      id: String(user._id),
      firstName: user.firstName?.trim() || "",
      lastName: user.lastName?.trim() || "",
      email: user.email?.trim() || "",
    });
  }

  return people;
}

function toPublicAttachment(
  doc: {
    _id: Types.ObjectId;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    uploadedByUserId: Types.ObjectId | string;
    createdAt: Date;
  },
  uploaders: Map<string, PublicUploader>,
): PublicRequisitionAttachment {
  const uploadedByUserId = String(doc.uploadedByUserId);
  return {
    id: String(doc._id),
    fileName: doc.fileName,
    contentType: doc.contentType,
    sizeBytes: doc.sizeBytes,
    uploadedBy: uploaders.get(uploadedByUserId) ?? null,
    createdAt: doc.createdAt.toISOString(),
  };
}

async function recordAttachmentAudit(input: {
  corporateId: Types.ObjectId | string;
  actorUserId: Types.ObjectId | string;
  requisitionId: Types.ObjectId | string;
  requisitionName: string;
  action: "requisition.attachment_added" | "requisition.attachment_removed";
  metadata: Record<string, unknown>;
}) {
  await recordAuditEvent({
    corporateId: input.corporateId,
    module: "procurement",
    action: input.action,
    actor: { type: "user", id: input.actorUserId },
    resource: {
      type: "requisition",
      id: input.requisitionId,
      displayName: input.requisitionName,
    },
    metadata: input.metadata,
  });
}

export async function listCorporateRequisitionAttachments(
  req: Request,
  requisitionId: string,
) {
  const { corporate } = await requireCorporatePermission(req, [
    "cart.manage",
    "cart.submit",
    "approvals.view",
    "approvals.approve",
  ]);

  await findRequisitionOrThrow(corporate._id, requisitionId);

  const attachments = await RequisitionAttachmentModel.find({
    corporateId: corporate._id,
    requisitionId,
  }).sort({ createdAt: -1 });

  const uploaders = await loadUploadersByUserId(
    attachments.map((item) => String(item.uploadedByUserId)),
  );

  return {
    items: attachments.map((item) => toPublicAttachment(item, uploaders)),
  };
}

export async function presignCorporateRequisitionAttachment(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate } = await requireCorporatePermission(req, "cart.manage");
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition.status);

  return createRequisitionAttachmentUpload({
    corporateId: String(corporate._id),
    requisitionId: String(requisition._id),
    body: input,
  });
}

export async function createCorporateRequisitionAttachment(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const data = createAttachmentSchema.parse(input);
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition.status);

  const expectedPrefix = requisitionAttachmentKeyPrefix(
    String(corporate._id),
    String(requisition._id),
  );
  if (!data.key.startsWith(expectedPrefix)) {
    throw new AppError("Invalid upload key", 400);
  }

  const existing = await RequisitionAttachmentModel.findOne({ key: data.key });
  if (existing) {
    throw new AppError("Attachment already registered", 409);
  }

  const attachment = await RequisitionAttachmentModel.create({
    corporateId: corporate._id,
    requisitionId: requisition._id,
    uploadedByUserId: user._id,
    key: data.key,
    fileName: data.fileName,
    contentType: data.contentType,
    sizeBytes: data.sizeBytes,
  });

  await recordAttachmentAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.attachment_added",
    metadata: {
      attachmentId: String(attachment._id),
      fileName: attachment.fileName,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
    },
  });

  const uploaders = await loadUploadersByUserId([String(user._id)]);
  return toPublicAttachment(attachment, uploaders);
}

export async function downloadCorporateRequisitionAttachment(
  req: Request,
  requisitionId: string,
  attachmentId: string,
  disposition: "attachment" | "inline" = "attachment",
) {
  const { corporate } = await requireCorporatePermission(req, [
    "cart.manage",
    "cart.submit",
    "approvals.view",
    "approvals.approve",
  ]);

  await findRequisitionOrThrow(corporate._id, requisitionId);

  if (!Types.ObjectId.isValid(attachmentId)) {
    throw new AppError("Attachment not found", 404);
  }

  const attachment = await RequisitionAttachmentModel.findOne({
    _id: attachmentId,
    corporateId: corporate._id,
    requisitionId,
  });

  if (!attachment) {
    throw new AppError("Attachment not found", 404);
  }

  const downloadUrl = await createPresignedGetUrl({
    key: attachment.key,
    fileName: attachment.fileName,
    disposition,
    expiresInSeconds: 300,
  });

  return {
    downloadUrl,
    fileName: attachment.fileName,
    contentType: attachment.contentType,
    expiresInSeconds: 300,
  };
}

export async function deleteCorporateRequisitionAttachment(
  req: Request,
  requisitionId: string,
  attachmentId: string,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition.status);

  if (!Types.ObjectId.isValid(attachmentId)) {
    throw new AppError("Attachment not found", 404);
  }

  const attachment = await RequisitionAttachmentModel.findOne({
    _id: attachmentId,
    corporateId: corporate._id,
    requisitionId,
  });

  if (!attachment) {
    throw new AppError("Attachment not found", 404);
  }

  await attachment.deleteOne();

  try {
    await deleteObject(attachment.key);
  } catch (error) {
    console.error("[attachments] failed to delete S3 object", {
      key: attachment.key,
      error,
    });
  }

  await recordAttachmentAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.attachment_removed",
    metadata: {
      attachmentId: String(attachment._id),
      fileName: attachment.fileName,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
    },
  });

  return { id: attachmentId };
}
