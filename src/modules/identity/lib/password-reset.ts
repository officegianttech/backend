import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const PASSWORD_RESET_CODE_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_RESEND_MS = 30 * 1000;
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;

export function createPasswordResetCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashPasswordResetSecret(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function createPasswordResetToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashPasswordResetSecret(token),
    expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
  };
}

export function secretsMatch(stored: string | null | undefined, candidateHash: string) {
  if (!stored || stored.length !== candidateHash.length) return false;
  return timingSafeEqual(Buffer.from(stored), Buffer.from(candidateHash));
}
