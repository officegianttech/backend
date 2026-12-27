import { createHash, randomBytes } from "node:crypto";

export const EMAIL_VERIFY_TTL_MS = 48 * 60 * 60 * 1000;
export const EMAIL_VERIFY_RESEND_MS = 60 * 1000;
export const EMAIL_UNVERIFIED_CODE = "EMAIL_UNVERIFIED";

export function createEmailVerifyToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashEmailVerifyToken(token),
    expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
  };
}

export function hashEmailVerifyToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
