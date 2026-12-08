import { env } from "../../../shared/config/env.js";
import { MembershipModel } from "../../identity/models/membership.js";
import { UserModel } from "../../identity/models/user.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import {
  PRODUCT_REJECT_REASON_LABELS,
  type ProductRejectReason,
} from "../models/product.js";

async function resolveVendorRecipient(vendorId: string) {
  const vendor = await VendorModel.findById(vendorId).select(
    "tradingName email",
  );
  if (!vendor) return null;

  const tradingName = vendor.tradingName?.trim() || "there";
  const vendorEmail = vendor.email?.trim();
  if (vendorEmail) {
    return {
      email: vendorEmail,
      recipientName: tradingName,
      tradingName,
    };
  }

  const ownership = await MembershipModel.findOne({
    orgType: "vendor",
    orgId: vendorId,
    role: "owner",
    status: "active",
  }).select("userId");

  if (!ownership) return null;

  const user = await UserModel.findById(ownership.userId).select(
    "email firstName",
  );
  if (!user?.email) return null;

  return {
    email: user.email,
    recipientName: user.firstName?.trim() || tradingName,
    tradingName,
  };
}

export async function sendProductListingRejectedEmail(input: {
  vendorId: string;
  productId: string;
  productName: string;
  sku: string;
  reason: ProductRejectReason;
  note?: string | null;
}) {
  const recipient = await resolveVendorRecipient(input.vendorId);
  if (!recipient) {
    console.warn(
      `No email recipient for vendor ${input.vendorId}; skipped listing rejection mail`,
    );
    return { sent: false as const, reason: "no_recipient" as const };
  }

  const editUrl = `${env.VENDOR_APP_URL.replace(/\/$/, "")}/products/${input.productId}/edit`;

  await sendTemplateEmail({
    to: recipient.email,
    subject: `Update needed: ${input.productName}`,
    template: "product-listing-rejected",
    data: {
      recipientName: recipient.recipientName,
      productName: input.productName,
      sku: input.sku,
      reasonLabel: PRODUCT_REJECT_REASON_LABELS[input.reason],
      note: input.note?.trim() || "",
      editUrl,
    },
  });

  return { sent: true as const };
}
