import { config } from "dotenv";
import { z } from "zod";
import { buildCorsOrigins } from "../http/cors-origins.js";

config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  PAYSTACK_SECRET_KEY: z.string().min(1, "PAYSTACK_SECRET_KEY is required"),
  PAYSTACK_PUBLIC_KEY: z.string().min(1, "PAYSTACK_PUBLIC_KEY is required"),
  AWS_REGION: z.string().trim().min(1).optional(),
  AWS_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
  AWS_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
  S3_BUCKET: z.string().trim().min(1).optional(),
  /** Optional CDN / custom base. Defaults to virtual-hosted S3 URL. */
  S3_PUBLIC_BASE_URL: z.string().trim().url().optional(),
  RESEND_API_KEY: z.string().trim().min(1, "RESEND_API_KEY is required"),
  RESEND_FROM_EMAIL: z
    .string()
    .trim()
    .min(1, "RESEND_FROM_EMAIL is required"),
  BACK_OFFICE_APP_URL: z.string().trim().url("BACK_OFFICE_APP_URL must be a URL"),
  VENDOR_APP_URL: z.string().trim().url("VENDOR_APP_URL must be a URL"),
  CORPORATE_APP_URL: z.string().trim().url("CORPORATE_APP_URL must be a URL"),
  MARKETPLACE_APP_URL: z
    .string()
    .trim()
    .url("MARKETPLACE_APP_URL must be a URL"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: buildCorsOrigins({
    corsOrigins: parsed.data.CORS_ORIGINS,
    appUrls: [
      parsed.data.BACK_OFFICE_APP_URL,
      parsed.data.VENDOR_APP_URL,
      parsed.data.CORPORATE_APP_URL,
      parsed.data.MARKETPLACE_APP_URL,
    ],
  }),
};
