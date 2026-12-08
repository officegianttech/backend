import { Resend } from "resend";
import { env } from "../../../shared/config/env.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { renderEmailTemplate } from "../lib/render-template.js";

let resendClient: Resend | null = null;

function getResend() {
  if (!resendClient) {
    resendClient = new Resend(env.RESEND_API_KEY);
  }
  return resendClient;
}

export type SendTemplateEmailInput = {
  to: string;
  subject: string;
  template: string;
  data: Record<string, unknown>;
};

export async function sendTemplateEmail(input: SendTemplateEmailInput) {
  const html = await renderEmailTemplate(input.template, input.data);
  const result = await getResend().emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: input.to,
    subject: input.subject,
    html,
  });

  if (result.error) {
    throw new AppError(
      result.error.message || "Failed to send email",
      502,
    );
  }

  return result.data;
}
