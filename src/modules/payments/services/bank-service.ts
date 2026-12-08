import { z } from "zod";
import { env } from "../../../shared/config/env.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import {
  listPaystackBanks,
  resolvePaystackAccount,
} from "../lib/paystack.js";

const resolveSchema = z.object({
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Enter a 10-digit NUBAN account number"),
  bankCode: z.string().trim().min(1, "Select a bank"),
});

const PAYSTACK_TEST_BANKS = [
  {
    name: "Paystack Test Bank",
    code: "001",
    slug: "paystack-test-bank",
  },
] as const;

function isPaystackTestMode() {
  return env.PAYSTACK_SECRET_KEY.startsWith("sk_test_");
}

export async function getNigerianBanks() {
  const banks = await listPaystackBanks("NGN");
  const mapped = banks
    .filter(
      (bank) =>
        bank.active &&
        !bank.is_deleted &&
        bank.currency === "NGN" &&
        Boolean(bank.code) &&
        Boolean(bank.name),
    )
    .map((bank) => ({
      name: bank.name,
      code: bank.code,
      slug: bank.slug,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (!isPaystackTestMode()) return mapped;

  // Test mode only allows a few live resolves/day — prefer Paystack test bank codes.
  const withoutTestCodes = mapped.filter(
    (bank) => !PAYSTACK_TEST_BANKS.some((test) => test.code === bank.code),
  );
  return [...PAYSTACK_TEST_BANKS, ...withoutTestCodes];
}

export async function resolveBankAccount(input: unknown) {
  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) {
    throw parsed.error;
  }

  try {
    const resolved = await resolvePaystackAccount(
      parsed.data.accountNumber,
      parsed.data.bankCode,
    );

    return {
      accountNumber: resolved.account_number,
      accountName: resolved.account_name,
      bankCode: parsed.data.bankCode,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Could not resolve that account number", 400);
  }
}
