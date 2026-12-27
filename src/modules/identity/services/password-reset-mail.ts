import { env } from "../../../shared/config/env.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";

export async function sendPasswordResetCodeEmail(input: {
  email: string;
  firstName: string;
  code: string;
}) {
  const marketplaceUrl = env.MARKETPLACE_APP_URL.replace(/\/$/, "");

  await sendTemplateEmail({
    to: input.email,
    subject: "Your Office Giant password reset code",
    template: "marketplace-password-reset",
    data: {
      firstName: input.firstName,
      email: input.email,
      digits: input.code.split(""),
      marketplaceUrl,
      heroImageUrl: `${marketplaceUrl}/emails/password-reset-hero.jpg`,
      year: new Date().getFullYear(),
    },
  });
}
