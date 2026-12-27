import { env } from "../../../shared/config/env.js";
import { sendTemplateEmail } from "../../mail/services/mail-service.js";
import type { Fulfillment } from "../models/fulfillment.js";
import type { Order } from "../models/order.js";

function formatNaira(amount: number) {
  return `NGN ${Math.round(amount).toLocaleString("en-NG")}`;
}

function formatPlacedAt(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Lagos",
  }).format(date);
}

function absoluteImageUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const marketplaceUrl = env.MARKETPLACE_APP_URL.replace(/\/$/, "");
  return `${marketplaceUrl}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

export async function sendMarketplaceOrderPlacedEmail(input: {
  order: Order;
  fulfillments: Fulfillment[];
}) {
  const email = input.order.buyer.email?.trim();
  if (!email) {
    console.warn(
      `No buyer email for order ${input.order.orderNumber}; skipped confirmation mail`,
    );
    return;
  }

  const firstName =
    input.order.buyer.firstName?.trim() ||
    input.order.buyer.lastName?.trim() ||
    "there";
  const marketplaceUrl = env.MARKETPLACE_APP_URL.replace(/\/$/, "");
  const items = input.fulfillments.flatMap((fulfillment) =>
    fulfillment.lines.map((line) => ({
      name: line.name,
      quantityLabel: `Quantity : ${line.quantity}`,
      amount: formatNaira(line.lineTotal),
      imageUrl: absoluteImageUrl(line.imageUrl ?? ""),
    })),
  );

  try {
    await sendTemplateEmail({
      to: email,
      subject: `Your order is confirmed — ${input.order.orderNumber}`,
      template: "marketplace-order-confirmed",
      data: {
        firstName,
        email,
        purchaseDate: formatPlacedAt(input.order.placedAt),
        orderNumber: input.order.orderNumber,
        items,
        subtotal: formatNaira(input.order.subtotal),
        discount: formatNaira(input.order.discount),
        showDiscount: input.order.discount > 0,
        shipping: formatNaira(input.order.shipping),
        vat: formatNaira(input.order.vat),
        total: formatNaira(input.order.total),
        trackUrl: `${marketplaceUrl}/track-orders`,
        marketplaceUrl,
        heroImageUrl: `${marketplaceUrl}/emails/order-confirmed-hero.jpg`,
        year: new Date().getFullYear(),
      },
    });
  } catch (error) {
    console.error(
      `Failed to send order confirmation for ${input.order.orderNumber}`,
      error,
    );
  }
}
