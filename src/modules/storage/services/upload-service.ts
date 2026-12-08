import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { createPresignedPutUrl } from "../lib/s3.js";

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_REQUISITION_ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
] as const;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_REQUISITION_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const productImagePresignSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z
    .number()
    .int()
    .positive()
    .max(MAX_IMAGE_BYTES, "Image must be 5MB or smaller"),
  purpose: z.literal("product-image").default("product-image"),
});

const requisitionAttachmentPresignSchema = z.object({
  contentType: z.enum(ALLOWED_REQUISITION_ATTACHMENT_TYPES),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z
    .number()
    .int()
    .positive()
    .max(
      MAX_REQUISITION_ATTACHMENT_BYTES,
      "File must be 10MB or smaller",
    ),
});

function extensionForContentType(contentType: string) {
  switch (contentType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "application/pdf":
      return "pdf";
    case "application/msword":
      return "doc";
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return "docx";
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      return "xlsx";
    case "text/csv":
      return "csv";
    default:
      return "jpg";
  }
}

function sanitizeFileStem(fileName: string, fallback = "file") {
  const stem = fileName.replace(/\.[^.]+$/, "").toLowerCase();
  const cleaned = stem.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned.slice(0, 48) || fallback;
}

export function requisitionAttachmentKeyPrefix(
  corporateId: string,
  requisitionId: string,
) {
  return `corporates/${corporateId}/requisitions/${requisitionId}/`;
}

export async function createProductImageUpload(input: {
  ownerKey: string;
  body: unknown;
}) {
  const parsed = productImagePresignSchema.parse(input.body);

  if (!ALLOWED_IMAGE_TYPES.includes(parsed.contentType)) {
    throw new AppError("Unsupported image type", 400);
  }

  const ext = extensionForContentType(parsed.contentType);
  const stem = sanitizeFileStem(parsed.fileName, "image");
  const key = `products/${input.ownerKey}/${Date.now()}-${randomUUID().slice(0, 8)}-${stem}.${ext}`;

  const signed = await createPresignedPutUrl({
    key,
    contentType: parsed.contentType,
  });

  return {
    ...signed,
    contentType: parsed.contentType,
    maxBytes: MAX_IMAGE_BYTES,
    expiresInSeconds: 300,
  };
}

export async function createRequisitionAttachmentUpload(input: {
  corporateId: string;
  requisitionId: string;
  body: unknown;
}) {
  const parsed = requisitionAttachmentPresignSchema.parse(input.body);

  const ext = extensionForContentType(parsed.contentType);
  const stem = sanitizeFileStem(parsed.fileName);
  const key = `${requisitionAttachmentKeyPrefix(
    input.corporateId,
    input.requisitionId,
  )}${Date.now()}-${randomUUID().slice(0, 8)}-${stem}.${ext}`;

  const signed = await createPresignedPutUrl({
    key,
    contentType: parsed.contentType,
  });

  return {
    uploadUrl: signed.uploadUrl,
    key: signed.key,
    contentType: parsed.contentType,
    fileName: parsed.fileName,
    maxBytes: MAX_REQUISITION_ATTACHMENT_BYTES,
    expiresInSeconds: 300,
  };
}
