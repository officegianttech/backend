import { env } from "../../../shared/config/env.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";

export async function sendIndividualWelcomeEmail(input: {
  email: string;
  firstName: string;
  token: string;
}) {
  const marketplaceUrl = env.MARKETPLACE_APP_URL.replace(/\/$/, "");
  const confirmUrl = `${marketplaceUrl}/confirm-email?token=${encodeURIComponent(input.token)}`;

  await sendTemplateEmail({
    to: input.email,
    subject: "Welcome to Office Giant! Confirm your account",
    template: "marketplace-welcome",
    data: {
      firstName: input.firstName,
      email: input.email,
      confirmUrl,
      marketplaceUrl,
      heroImageUrl: `${marketplaceUrl}/emails/welcome-hero.jpg`,
      year: new Date().getFullYear(),
    },
  });
}
