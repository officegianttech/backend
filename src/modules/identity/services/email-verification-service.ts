import { z } from "zod";
import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireUser } from "../lib/require-user.js";
import {
  createEmailVerifyToken,
  EMAIL_VERIFY_RESEND_MS,
  hashEmailVerifyToken,
} from "../lib/email-verify-token.js";
import { UserModel } from "../models/user.js";
import { sendIndividualWelcomeEmail } from "./email-verification-mail.js";

const confirmEmailSchema = z.object({
  token: z.string().trim().min(1, "Confirmation token is required"),
});

type UserDoc = InstanceType<typeof UserModel>;

export async function issueAndSendIndividualWelcome(user: UserDoc) {
  if (user.emailVerifiedAt) return;

  const issued = createEmailVerifyToken();
  user.emailVerifyTokenHash = issued.tokenHash;
  user.emailVerifyExpiresAt = issued.expiresAt;
  user.emailVerifySentAt = new Date();
  await user.save();

  await sendIndividualWelcomeEmail({
    email: user.email,
    firstName: user.firstName,
    token: issued.token,
  });
}

export async function confirmEmail(input: unknown) {
  const { token } = confirmEmailSchema.parse(input);
  const tokenHash = hashEmailVerifyToken(token);
  const user = await UserModel.findOne({ emailVerifyTokenHash: tokenHash }).select(
    "+emailVerifyTokenHash +emailVerifyExpiresAt",
  );

  if (!user) {
    throw new AppError("This confirmation link is invalid or has expired", 400);
  }

  if (user.emailVerifiedAt) {
    user.emailVerifyTokenHash = null;
    user.emailVerifyExpiresAt = null;
    await user.save();
    return { emailVerified: true as const };
  }

  if (!user.emailVerifyExpiresAt || user.emailVerifyExpiresAt.getTime() < Date.now()) {
    user.emailVerifyTokenHash = null;
    user.emailVerifyExpiresAt = null;
    await user.save();
    throw new AppError("This confirmation link has expired", 400);
  }

  user.emailVerifiedAt = new Date();
  user.emailVerifyTokenHash = null;
  user.emailVerifyExpiresAt = null;
  await user.save();

  return { emailVerified: true as const };
}

export async function resendEmailConfirmation(req: Request) {
  const { user } = await requireUser(req);
  if (user.emailVerifiedAt) {
    return { emailVerified: true as const, sent: false };
  }

  if (
    user.emailVerifySentAt &&
    Date.now() - user.emailVerifySentAt.getTime() < EMAIL_VERIFY_RESEND_MS
  ) {
    throw new AppError("Please wait a moment before requesting another email", 429);
  }

  try {
    await issueAndSendIndividualWelcome(user);
  } catch (error) {
    console.error("Resend welcome email failed", error);
    throw new AppError("Could not send the confirmation email", 502);
  }

  return { emailVerified: false as const, sent: true };
}
