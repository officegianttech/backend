import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../../shared/config/env.js";
import { AppError } from "../../../shared/middleware/error-handler.js";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

type PaystackResponse<T> = {
  status: boolean;
  message: string;
  data: T;
};

export type PaystackBank = {
  name: string;
  code: string;
  slug: string;
  active: boolean;
  is_deleted: boolean | null;
  currency: string;
  type: string;
};

export type PaystackResolvedAccount = {
  account_number: string;
  account_name: string;
  bank_id?: number;
};

export type PaystackInitializeResult = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export type PaystackVerifyResult = {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  paid_at?: string | null;
  gateway_response?: string;
  channel?: string;
  metadata?: Record<string, unknown> | null;
  id?: number;
};

async function paystackFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  let payload: PaystackResponse<T> | null = null;
  try {
    payload = (await response.json()) as PaystackResponse<T>;
  } catch {
    throw new AppError("Paystack returned an invalid response", 502);
  }

  if (!response.ok || !payload.status) {
    throw new AppError(
      payload.message || "Paystack request failed",
      response.status >= 400 && response.status < 500 ? response.status : 502,
    );
  }

  return payload.data;
}

export function listPaystackBanks(currency = "NGN") {
  const params = new URLSearchParams({
    currency,
    country: "nigeria",
  });
  return paystackFetch<PaystackBank[]>(`/bank?${params.toString()}`);
}

export function resolvePaystackAccount(
  accountNumber: string,
  bankCode: string,
) {
  const params = new URLSearchParams({
    account_number: accountNumber,
    bank_code: bankCode,
  });
  return paystackFetch<PaystackResolvedAccount>(
    `/bank/resolve?${params.toString()}`,
  );
}

export function initializePaystackTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  currency?: string;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
}) {
  return paystackFetch<PaystackInitializeResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      reference: input.reference,
      currency: input.currency ?? "NGN",
      metadata: input.metadata,
      callback_url: input.callbackUrl,
    }),
  });
}

export function verifyPaystackTransaction(reference: string) {
  return paystackFetch<PaystackVerifyResult>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

export function paystackChannel(value: string | null | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

/** Paystack signs webhooks with HMAC SHA512 of the raw body using the secret key. */
export function verifyPaystackWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
) {
  if (!signatureHeader) return false;
  const hash = createHmac("sha512", env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest("hex");
  const expected = Buffer.from(hash, "utf8");
  const received = Buffer.from(signatureHeader, "utf8");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

export function toPaystackAmountKobo(amountNaira: number) {
  return Math.round(amountNaira * 100);
}

export function fromPaystackAmountKobo(amountKobo: number) {
  return Math.round(amountKobo) / 100;
}
