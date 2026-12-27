import bcrypt from "bcryptjs";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  createPasswordResetCode,
  createPasswordResetToken,
  hashPasswordResetSecret,
  PASSWORD_RESET_CODE_TTL_MS,
  PASSWORD_RESET_MAX_ATTEMPTS,
  PASSWORD_RESET_RESEND_MS,
  secretsMatch,
} from "../lib/password-reset.js";
import { destroySessionsForUser } from "../lib/session-cookie.js";
import { UserModel } from "../models/user.js";
import { sendPasswordResetCodeEmail } from "./password-reset-mail.js";

const FORGOT_MESSAGE =
  "If an account exists, we've sent a verification code to your email.";
const INVALID_CODE_MESSAGE = "This code is invalid or has expired";
const INVALID_TOKEN_MESSAGE = "This reset link is invalid or has expired";

const RESET_SELECT =
  "+passwordResetCodeHash +passwordResetExpiresAt +passwordResetSentAt +passwordResetFailedAttempts +passwordResetTokenHash +passwordResetTokenExpiresAt +passwordHash";

const emailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

const verifySchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

const resetSchema = z.object({
  resetToken: z.string().trim().min(1, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

function clearResetState(user: InstanceType<typeof UserModel>) {
  user.passwordResetCodeHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordResetFailedAttempts = 0;
  user.passwordResetTokenHash = null;
  user.passwordResetTokenExpiresAt = null;
}

export async function requestPasswordReset(input: unknown) {
  const { email } = emailSchema.parse(input);
  const generic = { sent: true as const };

  const user = await UserModel.findOne({ email }).select(RESET_SELECT);
  if (!user || user.status !== "active") {
    return generic;
  }

  if (
    user.passwordResetSentAt &&
    Date.now() - user.passwordResetSentAt.getTime() < PASSWORD_RESET_RESEND_MS
  ) {
    return generic;
  }

  const code = createPasswordResetCode();
  user.passwordResetCodeHash = hashPasswordResetSecret(`${user.id}:${code}`);
  user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_CODE_TTL_MS);
  user.passwordResetSentAt = new Date();
  user.passwordResetFailedAttempts = 0;
  user.passwordResetTokenHash = null;
  user.passwordResetTokenExpiresAt = null;
  await user.save();

  try {
    await sendPasswordResetCodeEmail({
      email: user.email,
      firstName: user.firstName,
      code,
    });
  } catch (error) {
    console.error("Password reset email failed", error);
  }

  return generic;
}

export async function verifyPasswordResetCode(input: unknown) {
  const { email, code } = verifySchema.parse(input);
  const user = await UserModel.findOne({ email }).select(RESET_SELECT);

  if (!user || user.status !== "active") {
    throw new AppError(INVALID_CODE_MESSAGE, 400);
  }

  if (
    !user.passwordResetCodeHash ||
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt.getTime() < Date.now() ||
    (user.passwordResetFailedAttempts ?? 0) >= PASSWORD_RESET_MAX_ATTEMPTS
  ) {
    throw new AppError(INVALID_CODE_MESSAGE, 400);
  }

  const candidate = hashPasswordResetSecret(`${user.id}:${code}`);
  if (!secretsMatch(user.passwordResetCodeHash, candidate)) {
    user.passwordResetFailedAttempts = (user.passwordResetFailedAttempts ?? 0) + 1;
    if (user.passwordResetFailedAttempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      user.passwordResetCodeHash = null;
      user.passwordResetExpiresAt = null;
    }
    await user.save();
    throw new AppError(INVALID_CODE_MESSAGE, 400);
  }

  const issued = createPasswordResetToken();
  user.passwordResetCodeHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordResetFailedAttempts = 0;
  user.passwordResetTokenHash = issued.tokenHash;
  user.passwordResetTokenExpiresAt = issued.expiresAt;
  await user.save();

  return {
    resetToken: issued.token,
    expiresAt: issued.expiresAt.toISOString(),
  };
}

export async function resetPassword(input: unknown) {
  const { resetToken, password } = resetSchema.parse(input);
  const tokenHash = hashPasswordResetSecret(resetToken);
  const user = await UserModel.findOne({
    passwordResetTokenHash: tokenHash,
  }).select(RESET_SELECT);

  if (
    !user ||
    user.status !== "active" ||
    !user.passwordResetTokenExpiresAt ||
    user.passwordResetTokenExpiresAt.getTime() < Date.now()
  ) {
    throw new AppError(INVALID_TOKEN_MESSAGE, 400);
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  clearResetState(user);
  await user.save();
  await destroySessionsForUser(String(user._id));

  return null;
}

export { FORGOT_MESSAGE };
