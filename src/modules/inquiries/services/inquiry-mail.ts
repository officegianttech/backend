import { env } from "../../../shared/config/env.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";

export async function sendInquiryReceivedEmail(input: {
  email: string;
  firstName: string;
}) {
  const marketplaceUrl = `${env.CORPORATE_APP_URL.replace(/\/$/, "")}/marketplace`;

  await sendTemplateEmail({
    to: input.email,
    subject: "We received your Office Giant inquiry",
    template: "demo-inquiry-received",
    data: {
      firstName: input.firstName,
      marketplaceUrl,
    },
  });
}
