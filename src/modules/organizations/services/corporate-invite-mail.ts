import { env } from "../../../shared/config/env.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";

const INVITE_TTL_DAYS = 7;

export async function sendCorporateInviteEmail(input: {
  email: string;
  firstName: string;
  roleName: string;
  businessName: string;
  invitedByName: string;
  token: string;
}) {
  const acceptUrl = `${env.CORPORATE_APP_URL.replace(/\/$/, "")}/accept-invite?token=${encodeURIComponent(input.token)}`;

  await sendTemplateEmail({
    to: input.email,
    subject: `You're invited to ${input.businessName} on Office Giant`,
    template: "corporate-invite",
    data: {
      firstName: input.firstName,
      roleName: input.roleName,
      businessName: input.businessName,
      invitedByName: input.invitedByName,
      acceptUrl,
      expiresInDays: INVITE_TTL_DAYS,
    },
  });
}
