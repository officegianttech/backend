import type { Request } from "express";
import { Types, type HydratedDocument } from "mongoose";
import { z } from "zod";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { requireCorporateOwner } from "../lib/require-corporate-owner.js";
import { requireCorporatePermission } from "../lib/require-corporate-permission.js";
import { BranchModel, type Branch } from "../models/branch.js";

const optionalString = z.string().trim().optional().default("");

export const branchWriteSchema = z.object({
  name: z.string().trim().min(2, "Enter a branch name"),
  line1: z.string().trim().min(2, "Enter an address"),
  line2: optionalString,
  city: optionalString,
  state: optionalString,
  phone: optionalString,
  placeId: z.string().trim().optional().nullable(),
  lat: z.number().finite().optional().nullable(),
  lng: z.number().finite().optional().nullable(),
  isPrimary: z.boolean().optional(),
});

export const branchUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a branch name").optional(),
    line1: z.string().trim().min(2, "Enter an address").optional(),
    line2: z.string().trim().optional(),
    city: z.string().trim().optional(),
    state: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    placeId: z.string().trim().optional().nullable(),
    lat: z.number().finite().optional().nullable(),
    lng: z.number().finite().optional().nullable(),
    isPrimary: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update",
  });

type BranchDoc = HydratedDocument<Branch>;

export function toPublicBranch(branch: {
  id: string;
  name: string;
  line1: string;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  placeId?: string | null;
  lat?: number | null;
  lng?: number | null;
  isPrimary: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: branch.id,
    name: branch.name,
    line1: branch.line1,
    line2: branch.line2 ?? "",
    city: branch.city ?? "",
    state: branch.state ?? "",
    phone: branch.phone ?? "",
    placeId: branch.placeId ?? null,
    lat: branch.lat ?? null,
    lng: branch.lng ?? null,
    isPrimary: branch.isPrimary,
    status: branch.status,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

function assertOnboardingOpen(corporate: { onboardingCompletedAt?: Date | null }) {
  if (corporate.onboardingCompletedAt) {
    throw new AppError("Onboarding is already complete", 400);
  }
}

function duplicateNameError(error: unknown): never {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: number }).code === 11000
  ) {
    throw new AppError("A branch with this name already exists", 409);
  }
  throw error;
}

async function clearOtherPrimary(
  corporateId: Types.ObjectId,
  exceptBranchId?: Types.ObjectId,
) {
  await BranchModel.updateMany(
    {
      corporateId,
      isPrimary: true,
      ...(exceptBranchId ? { _id: { $ne: exceptBranchId } } : {}),
    },
    { $set: { isPrimary: false } },
  );
}

async function findBranchOrThrow(
  corporateId: Types.ObjectId,
  branchId: string,
): Promise<BranchDoc> {
  if (!Types.ObjectId.isValid(branchId)) {
    throw new AppError("Branch not found", 404);
  }

  const branch = await BranchModel.findOne({
    _id: branchId,
    corporateId,
  });

  if (!branch) {
    throw new AppError("Branch not found", 404);
  }

  return branch;
}

function applyBranchFields(
  branch: BranchDoc,
  data: Partial<z.infer<typeof branchWriteSchema>>,
) {
  if (data.name !== undefined) branch.name = data.name;
  if (data.line1 !== undefined) branch.line1 = data.line1;
  if (data.line2 !== undefined) branch.line2 = data.line2;
  if (data.city !== undefined) branch.city = data.city;
  if (data.state !== undefined) branch.state = data.state;
  if (data.phone !== undefined) branch.phone = data.phone;
  if (data.placeId !== undefined) branch.placeId = data.placeId || null;
  if (data.lat !== undefined) branch.lat = data.lat ?? null;
  if (data.lng !== undefined) branch.lng = data.lng ?? null;
}

export async function listCorporateBranches(req: Request) {
  const { corporate } = await requireCorporatePermission(req, [
    "branches.view",
    "branches.manage",
  ]);

  const status = typeof req.query.status === "string" ? req.query.status : null;
  const filter: Record<string, unknown> = { corporateId: corporate._id };
  if (status === "active" || status === "inactive") {
    filter.status = status;
  }

  const branches = await BranchModel.find(filter).sort({
    isPrimary: -1,
    createdAt: 1,
  });

  return branches.map((branch) => toPublicBranch(branch));
}

export async function getCorporateBranch(req: Request, branchId: string) {
  const { corporate } = await requireCorporatePermission(req, [
    "branches.view",
    "branches.manage",
  ]);
  const branch = await findBranchOrThrow(corporate._id, branchId);
  return toPublicBranch(branch);
}

export async function createCorporateBranch(req: Request, input: unknown) {
  const { corporate } = await requireCorporatePermission(req, "branches.manage");
  const data = branchWriteSchema.parse(input);

  const existingPrimary = await BranchModel.findOne({
    corporateId: corporate._id,
    isPrimary: true,
    status: "active",
  }).select("_id");

  const makePrimary = data.isPrimary === true || !existingPrimary;

  try {
    if (makePrimary) {
      await clearOtherPrimary(corporate._id);
    }

    const branch = await BranchModel.create({
      corporateId: corporate._id,
      name: data.name,
      line1: data.line1,
      line2: data.line2,
      city: data.city,
      state: data.state,
      phone: data.phone,
      placeId: data.placeId || null,
      lat: data.lat ?? null,
      lng: data.lng ?? null,
      isPrimary: makePrimary,
      status: "active",
    });

    return toPublicBranch(branch);
  } catch (error) {
    duplicateNameError(error);
  }
}

export async function updateCorporateBranch(
  req: Request,
  branchId: string,
  input: unknown,
) {
  const { corporate } = await requireCorporatePermission(req, "branches.manage");
  const data = branchUpdateSchema.parse(input);
  const branch = await findBranchOrThrow(corporate._id, branchId);

  applyBranchFields(branch, data);

  if (data.isPrimary === true) {
    if (branch.status !== "active") {
      throw new AppError("Only an active branch can be set as primary", 400);
    }
    await clearOtherPrimary(corporate._id, branch._id);
    branch.isPrimary = true;
  } else if (data.isPrimary === false && branch.isPrimary) {
    throw new AppError(
      "Set another branch as primary before unsetting this one",
      400,
    );
  }

  try {
    await branch.save();
  } catch (error) {
    duplicateNameError(error);
  }

  return toPublicBranch(branch);
}

export async function setCorporateBranchPrimary(req: Request, branchId: string) {
  const { corporate } = await requireCorporatePermission(req, "branches.manage");
  const branch = await findBranchOrThrow(corporate._id, branchId);

  if (branch.status !== "active") {
    throw new AppError("Only an active branch can be set as primary", 400);
  }

  await clearOtherPrimary(corporate._id, branch._id);
  branch.isPrimary = true;
  await branch.save();

  return toPublicBranch(branch);
}

export async function deactivateCorporateBranch(
  req: Request,
  branchId: string,
) {
  const { corporate } = await requireCorporatePermission(req, "branches.manage");
  const branch = await findBranchOrThrow(corporate._id, branchId);

  if (branch.status === "inactive") {
    return toPublicBranch(branch);
  }

  if (branch.isPrimary) {
    throw new AppError(
      "Set another branch as primary before deactivating this one",
      400,
    );
  }

  branch.status = "inactive";
  await branch.save();
  return toPublicBranch(branch);
}

export async function reactivateCorporateBranch(
  req: Request,
  branchId: string,
) {
  const { corporate } = await requireCorporatePermission(req, "branches.manage");
  const branch = await findBranchOrThrow(corporate._id, branchId);

  if (branch.status === "active") {
    return toPublicBranch(branch);
  }

  branch.status = "active";
  await branch.save();
  return toPublicBranch(branch);
}

/** Onboarding-only: upsert the primary branch while onboarding is open. */
export async function upsertPrimaryBranch(req: Request, input: unknown) {
  const { corporate } = await requireCorporateOwner(req);
  assertOnboardingOpen(corporate);

  const data = branchWriteSchema.parse(input);

  let branch = await BranchModel.findOne({
    corporateId: corporate._id,
    isPrimary: true,
    status: "active",
  });

  try {
    if (branch) {
      applyBranchFields(branch, data);
      await branch.save();
    } else {
      await clearOtherPrimary(corporate._id);
      branch = await BranchModel.create({
        corporateId: corporate._id,
        name: data.name,
        line1: data.line1,
        line2: data.line2,
        city: data.city,
        state: data.state,
        phone: data.phone,
        placeId: data.placeId || null,
        lat: data.lat ?? null,
        lng: data.lng ?? null,
        isPrimary: true,
        status: "active",
      });
    }
  } catch (error) {
    duplicateNameError(error);
  }

  return toPublicBranch(branch);
}
