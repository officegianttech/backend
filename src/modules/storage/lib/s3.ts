import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../../shared/config/env.js";
import { AppError } from "../../../shared/middleware/error-handler.js";

let client: S3Client | null = null;

export function assertS3Configured() {
  if (
    !env.AWS_REGION ||
    !env.AWS_ACCESS_KEY_ID ||
    !env.AWS_SECRET_ACCESS_KEY ||
    !env.S3_BUCKET
  ) {
    throw new AppError("File uploads are not configured", 503);
  }
}

function getS3Client() {
  assertS3Configured();
  if (!client) {
    client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }
  return client;
}

export function publicObjectUrl(key: string) {
  assertS3Configured();
  if (env.S3_PUBLIC_BASE_URL) {
    return `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, "")}/${key}`;
  }
  return `https://${env.S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;
}

export async function createPresignedPutUrl(input: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}) {
  const command = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: input.key,
    ContentType: input.contentType,
  });

  const uploadUrl = await getSignedUrl(getS3Client(), command, {
    expiresIn: input.expiresInSeconds ?? 60 * 5,
  });

  return {
    uploadUrl,
    publicUrl: publicObjectUrl(input.key),
    key: input.key,
  };
}

export async function createPresignedGetUrl(input: {
  key: string;
  fileName?: string;
  disposition?: "attachment" | "inline";
  expiresInSeconds?: number;
}) {
  const disposition = input.disposition ?? "attachment";
  const command = new GetObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: input.key,
    ResponseContentDisposition: input.fileName
      ? `${disposition}; filename="${input.fileName.replace(/"/g, "")}"`
      : undefined,
  });

  return getSignedUrl(getS3Client(), command, {
    expiresIn: input.expiresInSeconds ?? 60 * 5,
  });
}

export async function deleteObject(key: string) {
  assertS3Configured();
  await getS3Client().send(
    new DeleteObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
    }),
  );
}
