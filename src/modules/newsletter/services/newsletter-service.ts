import { z } from "zod";
import { NewsletterSubscriptionModel } from "../models/newsletter-subscription.js";

const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_IN_WINDOW = 8;
const USER_AGENT_MAX = 512;

const subscribeSchema = z.object({
  email: z.email("Enter an email."),
});

export type SubscribeNewsletterResult = {
  id: string;
};

function clientIp(ip: string) {
  return ip.trim().slice(0, 64);
}

export async function subscribeNewsletter(
  body: unknown,
  meta: { ip: string; userAgent: string },
): Promise<SubscribeNewsletterResult> {
  const input = subscribeSchema.parse(body);
  const email = input.email.trim().toLowerCase();
  const ip = clientIp(meta.ip);
  const userAgent = meta.userAgent.trim().slice(0, USER_AGENT_MAX);

  const existing = await NewsletterSubscriptionModel.findOne({ email }).select(
    "_id",
  );
  if (existing) {
    return { id: existing._id.toString() };
  }

  const recentFromIp = await NewsletterSubscriptionModel.countDocuments({
    ip,
    createdAt: { $gte: new Date(Date.now() - IP_WINDOW_MS) },
  });
  if (recentFromIp >= IP_MAX_IN_WINDOW) {
    const latest = await NewsletterSubscriptionModel.findOne({ ip })
      .sort({ createdAt: -1 })
      .select("_id");
    if (latest) return { id: latest._id.toString() };
  }

  const created = await NewsletterSubscriptionModel.create({
    email,
    ip,
    userAgent,
  });

  return { id: created._id.toString() };
}
