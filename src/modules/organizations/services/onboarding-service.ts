import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { VendorBankAccountModel } from "../models/vendor-bank-account.js";
import {
  VENDOR_DOCUMENT_IDS,
  VendorModel,
  type Vendor,
  type VendorDocumentId,
  type VendorOnboardingStep,
  type VendorStatus,
} from "../models/vendor.js";

const EDITABLE_STATUSES: VendorStatus[] = ["onboarding", "action_required"];

const companyDataSchema = z.object({
  tradingName: z.string().trim().min(1, "Enter a company name"),
  registrationNumber: z
    .string()
    .trim()
    .min(1, "Enter your CAC registration number"),
  taxId: z.string().trim().min(1, "Enter your tax ID / TIN"),
  phone: z.string().trim().min(1, "Enter a phone number"),
  email: z.email("Enter a valid business email"),
  addressLine1: z.string().trim().min(1, "Enter an address"),
});

const bankDataSchema = z.object({
  bankName: z.string().trim().min(1, "Select a bank"),
  bankCode: z.string().trim().min(1, "Select a bank"),
  accountName: z.string().trim().min(1, "Resolve the account to confirm the name"),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Enter a 10-digit NUBAN account number"),
});

const pickupCenterSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1, "Enter a center name"),
  addressLine1: z.string().trim().min(1, "Enter an address"),
  placeId: z.string().trim().min(1, "Select an address from the suggestions"),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
});

const hubsDataSchema = z.object({
  pickupCenters: z
    .array(pickupCenterSchema)
    .min(1, "Add at least one pickup center to continue"),
});

const documentSchema = z.object({
  id: z.enum(VENDOR_DOCUMENT_IDS),
  fileName: z.string().trim().min(1),
  uploadedAt: z.iso.datetime(),
});

const verificationDataSchema = z
  .object({
    documents: z.array(documentSchema),
  })
  .superRefine((value, ctx) => {
    const uploaded = new Set(value.documents.map((doc) => doc.id));
    for (const id of VENDOR_DOCUMENT_IDS) {
      if (!uploaded.has(id)) {
        ctx.addIssue({
          code: "custom",
          message: "Upload all required documents before continuing",
          path: ["documents"],
        });
        return;
      }
    }
  });

const saveOnboardingSchema = z.discriminatedUnion("step", [
  z.object({
    step: z.literal("company"),
    data: companyDataSchema,
  }),
  z.object({
    step: z.literal("bank"),
    data: bankDataSchema,
  }),
  z.object({
    step: z.literal("hubs"),
    data: hubsDataSchema,
  }),
  z.object({
    step: z.literal("verification"),
    data: verificationDataSchema,
  }),
]);

export type OnboardingPayload = {
  vendorId: string;
  status: VendorStatus;
  company: {
    tradingName: string;
    registrationNumber: string;
    taxId: string;
    phone: string;
    email: string;
    addressLine1: string;
  };
  bank: {
    bankName: string;
    bankCode: string;
    accountName: string;
    accountNumber: string;
  };
  pickupCenters: Array<{
    id: string;
    name: string;
    addressLine1: string;
    placeId?: string;
    lat?: number;
    lng?: number;
  }>;
  documents: Array<{
    id: VendorDocumentId;
    fileName: string;
    uploadedAt: string;
  }>;
  completedSteps: VendorOnboardingStep[];
  submittedAt?: string;
  reviewNote?: string;
  updatedAt: string;
};

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: number }).code === 11000
  );
}

function markStepComplete(
  completedSteps: VendorOnboardingStep[],
  step: VendorOnboardingStep,
) {
  if (completedSteps.includes(step)) return completedSteps;
  return [...completedSteps, step];
}

function assertEditable(vendor: Vendor & { status: VendorStatus }) {
  if (!EDITABLE_STATUSES.includes(vendor.status)) {
    throw new AppError("Onboarding can only be edited before submission", 409);
  }
}

async function toOnboardingPayload(
  vendor: InstanceType<typeof VendorModel>,
): Promise<OnboardingPayload> {
  const bank = await VendorBankAccountModel.findOne({
    vendorId: vendor._id,
    isPrimary: true,
  });

  const completedSteps = (vendor.completedSteps ?? []).filter(
    (step): step is VendorOnboardingStep =>
      step === "company" ||
      step === "bank" ||
      step === "hubs" ||
      step === "verification",
  );

  return {
    vendorId: vendor.id,
    status: vendor.status,
    company: {
      tradingName: vendor.tradingName ?? "",
      registrationNumber: vendor.registrationNumber ?? "",
      taxId: vendor.taxId ?? "",
      phone: vendor.phone ?? "",
      email: vendor.email ?? "",
      addressLine1: vendor.address?.line1 ?? "",
    },
    bank: {
      bankName: bank?.bankName ?? "",
      bankCode: bank?.bankCode ?? "",
      accountName: bank?.accountName ?? "",
      accountNumber: bank?.accountNumber ?? "",
    },
    pickupCenters: (vendor.pickupCenters ?? []).map((center) => ({
      id: center.id,
      name: center.name,
      addressLine1: center.addressLine1,
      placeId: center.placeId || undefined,
      lat: typeof center.lat === "number" ? center.lat : undefined,
      lng: typeof center.lng === "number" ? center.lng : undefined,
    })),
    documents: (vendor.documents ?? []).map((doc) => ({
      id: doc.id as VendorDocumentId,
      fileName: doc.fileName,
      uploadedAt: new Date(doc.uploadedAt).toISOString(),
    })),
    completedSteps,
    submittedAt: vendor.submittedAt
      ? new Date(vendor.submittedAt).toISOString()
      : undefined,
    reviewNote: vendor.reviewNote?.trim() || undefined,
    updatedAt: vendor.updatedAt.toISOString(),
  };
}

function requiredStepsComplete(payload: OnboardingPayload) {
  const required: VendorOnboardingStep[] = [
    "company",
    "bank",
    "hubs",
    "verification",
  ];
  return required.every((step) => payload.completedSteps.includes(step));
}

export async function getVendorOnboarding(vendorId: string) {
  const vendor = await VendorModel.findById(vendorId);
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }
  return toOnboardingPayload(vendor);
}

export async function saveVendorOnboardingStep(
  vendorId: string,
  input: unknown,
) {
  const parsed = saveOnboardingSchema.parse(input);
  const vendor = await VendorModel.findById(vendorId);
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }

  assertEditable(vendor);

  try {
    switch (parsed.step) {
      case "company": {
        vendor.tradingName = parsed.data.tradingName;
        vendor.legalName = parsed.data.tradingName;
        vendor.registrationNumber = parsed.data.registrationNumber;
        vendor.taxId = parsed.data.taxId;
        vendor.phone = parsed.data.phone;
        vendor.email = parsed.data.email;
        vendor.set("address", {
          line1: parsed.data.addressLine1,
          city: vendor.address?.city,
          state: vendor.address?.state,
        });
        vendor.set(
          "completedSteps",
          markStepComplete(
            (vendor.completedSteps ?? []) as VendorOnboardingStep[],
            "company",
          ),
        );
        break;
      }
      case "bank": {
        const existing = await VendorBankAccountModel.findOne({
          vendorId: vendor._id,
          isPrimary: true,
        });

        if (existing) {
          existing.bankName = parsed.data.bankName;
          existing.bankCode = parsed.data.bankCode;
          existing.accountName = parsed.data.accountName;
          existing.accountNumber = parsed.data.accountNumber;
          existing.status = "verified";
          await existing.save();
        } else {
          await VendorBankAccountModel.create({
            vendorId: vendor._id,
            bankName: parsed.data.bankName,
            bankCode: parsed.data.bankCode,
            accountName: parsed.data.accountName,
            accountNumber: parsed.data.accountNumber,
            currency: "NGN",
            isPrimary: true,
            status: "verified",
          });
        }

        vendor.set(
          "completedSteps",
          markStepComplete(
            (vendor.completedSteps ?? []) as VendorOnboardingStep[],
            "bank",
          ),
        );
        break;
      }
      case "hubs": {
        vendor.set(
          "pickupCenters",
          parsed.data.pickupCenters.map((center) => ({
            id: center.id,
            name: center.name,
            addressLine1: center.addressLine1,
            placeId: center.placeId,
            lat: center.lat,
            lng: center.lng,
          })),
        );
        vendor.set(
          "completedSteps",
          markStepComplete(
            (vendor.completedSteps ?? []) as VendorOnboardingStep[],
            "hubs",
          ),
        );
        break;
      }
      case "verification": {
        vendor.set(
          "documents",
          parsed.data.documents.map((doc) => ({
            id: doc.id,
            fileName: doc.fileName,
            uploadedAt: new Date(doc.uploadedAt),
          })),
        );
        vendor.set(
          "completedSteps",
          markStepComplete(
            (vendor.completedSteps ?? []) as VendorOnboardingStep[],
            "verification",
          ),
        );
        break;
      }
    }

    await vendor.save();
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError(
        "That CAC number or TIN is already registered to another vendor",
        409,
      );
    }
    throw error;
  }

  return toOnboardingPayload(vendor);
}

export async function submitVendorOnboarding(vendorId: string) {
  const vendor = await VendorModel.findById(vendorId);
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }

  assertEditable(vendor);

  const payload = await toOnboardingPayload(vendor);
  if (!requiredStepsComplete(payload)) {
    throw new AppError("Finish every section before submitting", 400);
  }

  if (!payload.bank.accountNumber) {
    throw new AppError("Add a payout bank before submitting", 400);
  }

  vendor.status = "pending_review";
  vendor.submittedAt = new Date();
  vendor.reviewedAt = null;
  vendor.reviewedBy = null;
  vendor.set("reviewNote", undefined);
  vendor.set(
    "completedSteps",
    ((vendor.completedSteps ?? []) as VendorOnboardingStep[]).filter(
      (step) => step !== "review",
    ),
  );
  await vendor.save();

  return toOnboardingPayload(vendor);
}

export async function reopenVendorOnboarding(vendorId: string) {
  const vendor = await VendorModel.findById(vendorId);
  if (!vendor) {
    throw new AppError("Vendor not found", 404);
  }

  if (vendor.status !== "action_required") {
    throw new AppError("Only action-required accounts can be reopened", 409);
  }

  vendor.status = "onboarding";
  vendor.set(
    "completedSteps",
    ((vendor.completedSteps ?? []) as VendorOnboardingStep[]).filter(
      (step) => step !== "review",
    ),
  );
  await vendor.save();

  return toOnboardingPayload(vendor);
}
