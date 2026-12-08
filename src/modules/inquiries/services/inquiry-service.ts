import { z } from "zod";
import {
  INQUIRY_HEAR_ABOUT_US,
  InquiryModel,
} from "../models/inquiry.js";
import { sendInquiryReceivedEmail } from "./inquiry-mail.js";

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_IN_WINDOW = 8;
const USER_AGENT_MAX = 512;

const createInquirySchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name."),
  lastName: z.string().trim().min(1, "Enter a last name."),
  email: z.email("Enter an email."),
  phone: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (value) => value === "" || value.replace(/\D/g, "").length >= 10,
      "Enter a phone number.",
    )
    .transform((value) => (value === "" ? undefined : value)),
  company: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((value) => (value === "" ? undefined : value)),
  hearAboutUs: z.enum(INQUIRY_HEAR_ABOUT_US, {
    error: "Choose an option.",
  }),
  newsletter: z.boolean().optional().default(false),
});

export type CreateInquiryResult = {
  id: string;
};

function clientIp(ip: string) {
  return ip.trim().slice(0, 64);
}

async function findRecentByEmail(email: string) {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS);
  return InquiryModel.findOne({
    email,
    createdAt: { $gte: since },
  })
    .sort({ createdAt: -1 })
    .select("_id");
}

async function countRecentByIp(ip: string) {
  if (!ip) return 0;
  const since = new Date(Date.now() - IP_WINDOW_MS);
  return InquiryModel.countDocuments({
    ip,
    createdAt: { $gte: since },
  });
}

async function findLatestByIp(ip: string) {
  if (!ip) return null;
  return InquiryModel.findOne({ ip })
    .sort({ createdAt: -1 })
    .select("_id");
}

async function sendAcknowledgement(input: {
  email: string;
  firstName: string;
}) {
  try {
    await sendInquiryReceivedEmail(input);
  } catch (error) {
    console.error("Failed to send inquiry acknowledgement:", error);
  }
}

export async function createInquiry(
  body: unknown,
  meta: { ip: string; userAgent: string },
): Promise<CreateInquiryResult> {
  const input = createInquirySchema.parse(body);
  const email = input.email.trim().toLowerCase();
  const ip = clientIp(meta.ip);
  const userAgent = meta.userAgent.trim().slice(0, USER_AGENT_MAX);

  const duplicate = await findRecentByEmail(email);
  if (duplicate) {
    return { id: duplicate._id.toString() };
  }

  const recentFromIp = await countRecentByIp(ip);
  if (recentFromIp >= IP_MAX_IN_WINDOW) {
    const latest = await findLatestByIp(ip);
    if (latest) return { id: latest._id.toString() };
  }

  const created = await InquiryModel.create({
    source: "book-a-demo",
    status: "new",
    firstName: input.firstName,
    lastName: input.lastName,
    email,
    phone: input.phone ?? null,
    company: input.company ?? null,
    hearAboutUs: input.hearAboutUs,
    newsletter: input.newsletter,
    newsletterConsentedAt: input.newsletter ? new Date() : null,
    ip,
    userAgent,
  });

  await sendAcknowledgement({
    email,
    firstName: input.firstName,
  });

  return { id: created._id.toString() };
}
