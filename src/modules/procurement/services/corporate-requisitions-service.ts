import type { Request } from "express";
import { Types, type HydratedDocument } from "mongoose";
import { z } from "zod";
import {
  listResourceAuditEvents,
  recordAuditEvent,
} from "../../audit/services/audit-service.js";
import { UserModel } from "../../identity/models/user.js";
import { CategoryModel } from "../../catalog/models/category.js";
import { ProductModel } from "../../catalog/models/product.js";
import { VendorModel } from "../../organizations/models/vendor.js";
import { BranchModel } from "../../organizations/models/branch.js";
import { requireCorporatePermission } from "../../organizations/lib/require-corporate-permission.js";
import {
  paginatedResult,
  parsePagination,
} from "../../../shared/http/pagination.js";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { deleteObject } from "../../storage/lib/s3.js";
import { RequisitionAttachmentModel } from "../models/requisition-attachment.js";
import {
  RequisitionModel,
  REQUISITION_REJECTION_REASONS,
  REQUISITION_STATUSES,
  type Requisition,
  type RequisitionRejectionReason,
  type RequisitionStatus,
} from "../models/requisition.js";
import {
  loadOrderSummariesByIds,
  type PublicOrderSummary,
} from "./corporate-orders-service.js";
import {
  issueInvoiceOnApprove,
  toPublicInvoice,
} from "./corporate-invoices-service.js";

const requisitionRejectionReasonLabels: Record<
  RequisitionRejectionReason,
  string
> = {
  out_of_budget: "Out of budget",
  wrong_items: "Wrong items or quantities",
  missing_info: "Missing details or justification",
  policy: "Doesn't meet company policy",
  duplicate: "Duplicate requisition",
  not_needed: "No longer needed",
  wrong_branch: "Wrong branch or delivery location",
  other: "Other",
};

function formatRejectionDecisionNote(
  reason: RequisitionRejectionReason,
  details: string,
) {
  const label = requisitionRejectionReasonLabels[reason];
  const trimmed = details.trim();
  return trimmed ? `${label} — ${trimmed}` : label;
}

type RequisitionDoc = HydratedDocument<Requisition>;

const objectIdString = z
  .string()
  .trim()
  .refine((value) => Types.ObjectId.isValid(value), "Invalid id");

export const createRequisitionSchema = z.object({
  name: z.string().trim().min(2, "Enter a requisition name"),
  branchId: objectIdString,
  note: z.string().trim().optional().default(""),
});

export const updateRequisitionSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a requisition name").optional(),
    branchId: objectIdString.optional(),
    note: z.string().trim().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update",
  });

export const upsertRequisitionLineSchema = z.object({
  productId: objectIdString,
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
});

export const updateRequisitionLineSchema = z.object({
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
});

export const approveRequisitionSchema = z.object({
  note: z.string().trim().optional().default(""),
});

export const rejectRequisitionSchema = z
  .object({
    reason: z.enum(REQUISITION_REJECTION_REASONS),
    details: z.string().trim().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.reason === "other" && !value.details) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["details"],
        message: "Add details when choosing Other",
      });
    }
  });

/** @deprecated Prefer approveRequisitionSchema / rejectRequisitionSchema. */
export const decideRequisitionSchema = approveRequisitionSchema;

export type PublicRequisitionLine = {
  productId: string;
  name: string;
  sku: string;
  categoryName: string;
  imageUrl: string;
  unit: string;
  unitLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  /** Live marketplace availability (not snapshotted). */
  available: boolean;
  /** Live stock count; 0 when product is missing. */
  stock: number;
};

export type PublicRequisitionPerson = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type PublicRequisition = {
  id: string;
  name: string;
  status: RequisitionStatus;
  branchId: string;
  branchName: string;
  note: string;
  itemCount: number;
  estimatedTotal: number;
  createdByUserId: string;
  createdBy: PublicRequisitionPerson | null;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedByUserId: string | null;
  decidedBy: PublicRequisitionPerson | null;
  decisionNote: string;
  rejectionReason: RequisitionRejectionReason | null;
  rejectionDetails: string;
  invoiceId: string | null;
  orderId: string | null;
  order: PublicOrderSummary | null;
  lines: PublicRequisitionLine[];
  createdAt: string;
  updatedAt: string;
};

export type PublicRequisitionActivityChange = {
  field: string;
  from: unknown;
  to: unknown;
};

export type PublicRequisitionActivityEvent = {
  id: string;
  occurredAt: string;
  action: string;
  actor: PublicRequisitionPerson | null;
  resourceDisplayName: string;
  changes: PublicRequisitionActivityChange[];
  metadata: Record<string, unknown>;
};

async function recordRequisitionAudit(input: {
  corporateId: Types.ObjectId | string;
  actorUserId: Types.ObjectId | string;
  requisitionId: Types.ObjectId | string;
  requisitionName: string;
  action: string;
  changes?: Array<{ field: string; from?: unknown; to?: unknown }>;
  metadata?: Record<string, unknown>;
}) {
  await recordAuditEvent({
    corporateId: input.corporateId,
    module: "procurement",
    action: input.action,
    actor: { type: "user", id: input.actorUserId },
    resource: {
      type: "requisition",
      id: input.requisitionId,
      displayName: input.requisitionName,
    },
    changes: input.changes,
    metadata: input.metadata,
  });
}

function recomputeTotals(doc: RequisitionDoc) {
  let itemCount = 0;
  let estimatedTotal = 0;

  for (const line of doc.lines) {
    const quantity = Math.max(0, Math.round(line.quantity));
    const unitPrice = Math.max(0, Math.round(line.unitPrice));
    line.quantity = quantity;
    line.unitPrice = unitPrice;
    itemCount += quantity;
    estimatedTotal += quantity * unitPrice;
  }

  doc.itemCount = itemCount;
  doc.estimatedTotal = estimatedTotal;
}

type LineLiveData = {
  available: boolean;
  stock: number;
  imageUrl: string;
};

function primaryProductImageUrl(images: unknown): string {
  if (!Array.isArray(images)) return "";
  const first = images.find(
    (image) => typeof image === "string" && image.trim().length > 0,
  );
  return typeof first === "string" ? first.trim() : "";
}

async function loadLineLiveDataByProductId(
  productIds: string[],
): Promise<Map<string, LineLiveData>> {
  const uniqueIds = [
    ...new Set(productIds.filter((id) => Types.ObjectId.isValid(id))),
  ];
  const liveByProductId = new Map<string, LineLiveData>();

  if (uniqueIds.length === 0) return liveByProductId;

  const products = await ProductModel.find({
    _id: { $in: uniqueIds },
  }).select("stock status vendorId images");

  const vendorIds = [
    ...new Set(
      products
        .filter((product) => product.vendorId)
        .map((product) => String(product.vendorId)),
    ),
  ];
  const approvedVendors = await VendorModel.find({
    _id: { $in: vendorIds },
    status: "approved",
  }).select("_id");
  const approvedVendorIds = new Set(
    approvedVendors.map((vendor) => String(vendor._id)),
  );

  for (const product of products) {
    const stock = Math.max(0, Math.floor(product.stock ?? 0));
    const isFirstParty = !product.vendorId;
    const partnerOk =
      isFirstParty || approvedVendorIds.has(String(product.vendorId));
    liveByProductId.set(String(product._id), {
      stock,
      imageUrl: primaryProductImageUrl(product.images),
      available: product.status === "active" && stock > 0 && partnerOk,
    });
  }

  return liveByProductId;
}

function lineLiveDataFor(
  productId: string,
  quantity: number,
  snapshotImageUrl: string,
  liveByProductId: Map<string, LineLiveData>,
): LineLiveData {
  const live = liveByProductId.get(productId);
  if (!live) {
    return {
      available: false,
      stock: 0,
      imageUrl: snapshotImageUrl,
    };
  }

  return {
    stock: live.stock,
    imageUrl: live.imageUrl || snapshotImageUrl,
    available: live.available && live.stock >= quantity,
  };
}

async function loadPeopleByUserId(
  userIds: Array<string | null | undefined>,
): Promise<Map<string, PublicRequisitionPerson>> {
  const uniqueIds = [
    ...new Set(
      userIds.filter(
        (id): id is string =>
          typeof id === "string" && Types.ObjectId.isValid(id),
      ),
    ),
  ];
  const people = new Map<string, PublicRequisitionPerson>();
  if (uniqueIds.length === 0) return people;

  const users = await UserModel.find({ _id: { $in: uniqueIds } }).select(
    "firstName lastName email",
  );

  for (const user of users) {
    people.set(String(user._id), {
      id: String(user._id),
      firstName: user.firstName?.trim() || "",
      lastName: user.lastName?.trim() || "",
      email: user.email?.trim() || "",
    });
  }

  return people;
}

function personFromMap(
  userId: string | null,
  peopleByUserId: Map<string, PublicRequisitionPerson>,
): PublicRequisitionPerson | null {
  if (!userId) return null;
  return peopleByUserId.get(userId) ?? null;
}

export async function toPublicRequisition(
  doc: {
    id: string;
    name: string;
    status: string;
    branchId: Types.ObjectId | string;
    branchName: string;
    note?: string | null;
    itemCount: number;
    estimatedTotal: number;
    createdByUserId: Types.ObjectId | string;
    submittedAt?: Date | null;
    decidedAt?: Date | null;
    decidedByUserId?: Types.ObjectId | string | null;
    decisionNote?: string | null;
    rejectionReason?: RequisitionRejectionReason | string | null;
    rejectionDetails?: string | null;
    invoiceId?: Types.ObjectId | string | null;
    orderId?: Types.ObjectId | string | null;
    lines: Array<{
      productId: Types.ObjectId | string;
      name: string;
      sku?: string | null;
      categoryName?: string | null;
      imageUrl?: string | null;
      unit: string;
      unitLabel: string;
      unitPrice: number;
      quantity: number;
    }>;
    createdAt: Date;
    updatedAt: Date;
  },
  liveByProductId?: Map<string, LineLiveData>,
  peopleByUserId?: Map<string, PublicRequisitionPerson>,
  orderSummary?: PublicOrderSummary | null,
): Promise<PublicRequisition> {
  const liveData =
    liveByProductId ??
    (await loadLineLiveDataByProductId(
      doc.lines.map((line) => String(line.productId)),
    ));

  const createdByUserId = String(doc.createdByUserId);
  const decidedByUserId = doc.decidedByUserId
    ? String(doc.decidedByUserId)
    : null;
  const people =
    peopleByUserId ??
    (await loadPeopleByUserId([createdByUserId, decidedByUserId]));

  return {
    id: doc.id,
    name: doc.name,
    status: doc.status as RequisitionStatus,
    branchId: String(doc.branchId),
    branchName: doc.branchName,
    note: doc.note ?? "",
    itemCount: doc.itemCount,
    estimatedTotal: doc.estimatedTotal,
    createdByUserId,
    createdBy: personFromMap(createdByUserId, people),
    submittedAt: doc.submittedAt ? doc.submittedAt.toISOString() : null,
    decidedAt: doc.decidedAt ? doc.decidedAt.toISOString() : null,
    decidedByUserId,
    decidedBy: personFromMap(decidedByUserId, people),
    decisionNote: doc.decisionNote ?? "",
    rejectionReason:
      doc.rejectionReason &&
      (REQUISITION_REJECTION_REASONS as readonly string[]).includes(
        doc.rejectionReason,
      )
        ? (doc.rejectionReason as RequisitionRejectionReason)
        : null,
    rejectionDetails: doc.rejectionDetails ?? "",
    invoiceId: doc.invoiceId ? String(doc.invoiceId) : null,
    orderId: doc.orderId ? String(doc.orderId) : null,
    order: orderSummary ?? null,
    lines: doc.lines.map((line) => {
      const productId = String(line.productId);
      const snapshotImageUrl = line.imageUrl?.trim() || "";
      const { available, stock, imageUrl } = lineLiveDataFor(
        productId,
        line.quantity,
        snapshotImageUrl,
        liveData,
      );

      return {
        productId,
        name: line.name,
        sku: line.sku?.trim() || "",
        categoryName: line.categoryName ?? "",
        imageUrl,
        unit: line.unit,
        unitLabel: line.unitLabel,
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        lineTotal: line.quantity * line.unitPrice,
        available,
        stock,
      };
    }),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function findRequisitionOrThrow(
  corporateId: Types.ObjectId,
  requisitionId: string,
): Promise<RequisitionDoc> {
  if (!Types.ObjectId.isValid(requisitionId)) {
    throw new AppError("Requisition not found", 404);
  }

  const requisition = await RequisitionModel.findOne({
    _id: requisitionId,
    corporateId,
  });

  if (!requisition) {
    throw new AppError("Requisition not found", 404);
  }

  return requisition;
}

function assertDraft(requisition: RequisitionDoc) {
  if (requisition.status !== "draft") {
    throw new AppError("Only draft requisitions can be edited", 400);
  }
}

async function resolveActiveBranch(
  corporateId: Types.ObjectId,
  branchId: string,
) {
  const branch = await BranchModel.findOne({
    _id: branchId,
    corporateId,
    status: "active",
  });

  if (!branch) {
    throw new AppError("Branch not found or inactive", 404);
  }

  return branch;
}

async function resolveActiveProduct(productId: string) {
  const product = await ProductModel.findOne({
    _id: productId,
    status: "active",
  });

  if (!product) {
    throw new AppError("Product not found", 404);
  }

  // 1P (no partner) is buyable. Sourced listings need an approved partner.
  if (product.vendorId) {
    const vendor = await VendorModel.findOne({
      _id: product.vendorId,
      status: "approved",
    }).select("_id");
    if (!vendor) {
      throw new AppError("Product not found", 404);
    }
  }

  return { product };
}

async function resolveProductCategoryName(categoryId: Types.ObjectId | string) {
  const category = await CategoryModel.findById(categoryId).select("name");
  return category?.name?.trim() || "";
}

export async function listCorporateRequisitions(req: Request) {
  const { corporate } = await requireCorporatePermission(req, [
    "cart.manage",
    "cart.submit",
    "approvals.view",
    "approvals.approve",
  ]);

  const pagination = parsePagination(req.query);
  const statusRaw =
    typeof req.query.status === "string" ? req.query.status : null;
  const status =
    statusRaw &&
    (REQUISITION_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as RequisitionStatus)
      : null;

  const filter: Record<string, unknown> = { corporateId: corporate._id };
  if (status) filter.status = status;

  const sortRaw =
    typeof req.query.sort === "string" ? req.query.sort : "updated-desc";
  const sort: Record<string, 1 | -1> =
    sortRaw === "updated-asc"
      ? { updatedAt: 1 }
      : sortRaw === "name-asc"
        ? { name: 1 }
        : sortRaw === "name-desc"
          ? { name: -1 }
          : { updatedAt: -1 };

  const [items, total] = await Promise.all([
    RequisitionModel.find(filter)
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit),
    RequisitionModel.countDocuments(filter),
  ]);

  const liveByProductId = await loadLineLiveDataByProductId(
    items.flatMap((item) =>
      item.lines.map((line) => String(line.productId)),
    ),
  );
  const peopleByUserId = await loadPeopleByUserId(
    items.flatMap((item) => [
      String(item.createdByUserId),
      item.decidedByUserId ? String(item.decidedByUserId) : null,
    ]),
  );

  const orderSummaries = await loadOrderSummariesByIds(
    items.map((item) => item.orderId),
  );

  return paginatedResult(
    await Promise.all(
      items.map((item) =>
        toPublicRequisition(
          item,
          liveByProductId,
          peopleByUserId,
          item.orderId
            ? (orderSummaries.get(String(item.orderId)) ?? null)
            : null,
        ),
      ),
    ),
    total,
    pagination.page,
    pagination.limit,
  );
}

export async function getCorporateRequisition(
  req: Request,
  requisitionId: string,
) {
  const { corporate } = await requireCorporatePermission(req, [
    "cart.manage",
    "cart.submit",
    "approvals.view",
    "approvals.approve",
  ]);
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  const orderSummaries = await loadOrderSummariesByIds([requisition.orderId]);
  const orderSummary = requisition.orderId
    ? (orderSummaries.get(String(requisition.orderId)) ?? null)
    : null;
  return await toPublicRequisition(
    requisition,
    undefined,
    undefined,
    orderSummary,
  );
}

const APPROVAL_STATUSES = [
  "pending_approval",
  "approved",
  "rejected",
] as const satisfies readonly RequisitionStatus[];

export async function listCorporateApprovals(req: Request) {
  const { corporate } = await requireCorporatePermission(req, [
    "approvals.view",
    "approvals.approve",
  ]);

  const pagination = parsePagination(req.query);
  const statusRaw =
    typeof req.query.status === "string" ? req.query.status : null;
  const status =
    statusRaw &&
    (APPROVAL_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as (typeof APPROVAL_STATUSES)[number])
      : null;

  const filter: Record<string, unknown> = {
    corporateId: corporate._id,
    status: status ? status : { $in: [...APPROVAL_STATUSES] },
  };

  const sortRaw =
    typeof req.query.sort === "string" ? req.query.sort : "submitted-desc";
  const sort: Record<string, 1 | -1> =
    sortRaw === "submitted-asc"
      ? { submittedAt: 1, createdAt: 1 }
      : sortRaw === "total-desc"
        ? { estimatedTotal: -1, submittedAt: -1 }
        : sortRaw === "total-asc"
          ? { estimatedTotal: 1, submittedAt: -1 }
          : { submittedAt: -1, createdAt: -1 };

  const [items, total] = await Promise.all([
    RequisitionModel.find(filter)
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit),
    RequisitionModel.countDocuments(filter),
  ]);

  const liveByProductId = await loadLineLiveDataByProductId(
    items.flatMap((item) =>
      item.lines.map((line) => String(line.productId)),
    ),
  );
  const peopleByUserId = await loadPeopleByUserId(
    items.flatMap((item) => [
      String(item.createdByUserId),
      item.decidedByUserId ? String(item.decidedByUserId) : null,
    ]),
  );

  const orderSummaries = await loadOrderSummariesByIds(
    items.map((item) => item.orderId),
  );

  return paginatedResult(
    await Promise.all(
      items.map((item) =>
        toPublicRequisition(
          item,
          liveByProductId,
          peopleByUserId,
          item.orderId
            ? (orderSummaries.get(String(item.orderId)) ?? null)
            : null,
        ),
      ),
    ),
    total,
    pagination.page,
    pagination.limit,
  );
}

export async function createCorporateRequisition(
  req: Request,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const data = createRequisitionSchema.parse(input);
  const branch = await resolveActiveBranch(corporate._id, data.branchId);

  const requisition = await RequisitionModel.create({
    corporateId: corporate._id,
    branchId: branch._id,
    branchName: branch.name,
    createdByUserId: user._id,
    name: data.name,
    note: data.note,
    status: "draft",
    lines: [],
    itemCount: 0,
    estimatedTotal: 0,
  });

  await recordRequisitionAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.created",
    metadata: {
      branchId: String(branch._id),
      branchName: branch.name,
    },
  });

  return await toPublicRequisition(requisition);
}

export async function updateCorporateRequisition(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const data = updateRequisitionSchema.parse(input);
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  const changes: Array<{ field: string; from?: unknown; to?: unknown }> = [];

  if (data.name !== undefined && data.name !== requisition.name) {
    changes.push({ field: "name", from: requisition.name, to: data.name });
    requisition.name = data.name;
  }
  if (data.note !== undefined && data.note !== requisition.note) {
    changes.push({ field: "note", from: requisition.note, to: data.note });
    requisition.note = data.note;
  }

  if (data.branchId !== undefined) {
    const branch = await resolveActiveBranch(corporate._id, data.branchId);
    if (String(requisition.branchId) !== String(branch._id)) {
      changes.push({
        field: "branchId",
        from: String(requisition.branchId),
        to: String(branch._id),
      });
      changes.push({
        field: "branchName",
        from: requisition.branchName,
        to: branch.name,
      });
      requisition.branchId = branch._id;
      requisition.branchName = branch.name;
    }
  }

  await requisition.save();

  if (changes.length > 0) {
    await recordRequisitionAudit({
      corporateId: corporate._id,
      actorUserId: user._id,
      requisitionId: requisition._id,
      requisitionName: requisition.name,
      action: "requisition.updated",
      changes,
    });
  }

  return await toPublicRequisition(requisition);
}

export async function deleteCorporateRequisition(
  req: Request,
  requisitionId: string,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  const attachments = await RequisitionAttachmentModel.find({
    corporateId: corporate._id,
    requisitionId: requisition._id,
  });

  await recordRequisitionAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.deleted",
    metadata: {
      attachmentCount: attachments.length,
      lineCount: requisition.lines.length,
      itemCount: requisition.itemCount,
      estimatedTotal: requisition.estimatedTotal,
    },
  });

  if (attachments.length > 0) {
    await RequisitionAttachmentModel.deleteMany({
      corporateId: corporate._id,
      requisitionId: requisition._id,
    });

    await Promise.all(
      attachments.map(async (attachment) => {
        try {
          await deleteObject(attachment.key);
        } catch (error) {
          console.error("[requisitions] failed to delete attachment object", {
            key: attachment.key,
            requisitionId: String(requisition._id),
            error,
          });
        }
      }),
    );
  }

  await requisition.deleteOne();
  return { id: requisitionId };
}

export async function upsertCorporateRequisitionLine(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const data = upsertRequisitionLineSchema.parse(input);
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  const { product } = await resolveActiveProduct(data.productId);
  const categoryName = await resolveProductCategoryName(product.categoryId);
  const imageUrl = primaryProductImageUrl(product.images);
  const sku = product.sku?.trim() || "";
  const supplyPartnerId = product.vendorId ?? null;
  const existing = requisition.lines.find(
    (line) => String(line.productId) === String(product._id),
  );
  const previousQuantity = existing?.quantity;
  const isNewLine = !existing;

  if (existing) {
    existing.quantity = data.quantity;
    existing.unitPrice = Math.round(product.unitPrice);
    existing.name = product.name;
    existing.sku = sku;
    existing.categoryName = categoryName;
    existing.vendorName = "";
    existing.imageUrl = imageUrl;
    existing.unit = product.unit;
    existing.unitLabel = product.unitLabel;
    existing.vendorId = supplyPartnerId as typeof existing.vendorId;
  } else {
    requisition.lines.push({
      productId: product._id,
      vendorId: supplyPartnerId as (typeof requisition.lines)[number]["vendorId"],
      name: product.name,
      sku,
      categoryName,
      vendorName: "",
      imageUrl,
      unit: product.unit,
      unitLabel: product.unitLabel,
      unitPrice: Math.round(product.unitPrice),
      quantity: data.quantity,
    });
  }

  recomputeTotals(requisition);
  await requisition.save();

  if (isNewLine) {
    await recordRequisitionAudit({
      corporateId: corporate._id,
      actorUserId: user._id,
      requisitionId: requisition._id,
      requisitionName: requisition.name,
      action: "requisition.line_added",
      metadata: {
        productId: String(product._id),
        productName: product.name,
        quantity: data.quantity,
      },
    });
  } else if (previousQuantity !== data.quantity) {
    await recordRequisitionAudit({
      corporateId: corporate._id,
      actorUserId: user._id,
      requisitionId: requisition._id,
      requisitionName: requisition.name,
      action: "requisition.line_quantity_changed",
      changes: [
        {
          field: "quantity",
          from: previousQuantity,
          to: data.quantity,
        },
      ],
      metadata: {
        productId: String(product._id),
        productName: product.name,
      },
    });
  }

  return await toPublicRequisition(requisition);
}

export async function updateCorporateRequisitionLine(
  req: Request,
  requisitionId: string,
  productId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );
  const data = updateRequisitionLineSchema.parse(input);

  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Line not found", 404);
  }

  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  const line = requisition.lines.find(
    (item) => String(item.productId) === productId,
  );
  if (!line) {
    throw new AppError("Line not found", 404);
  }

  const previousQuantity = line.quantity;
  line.quantity = data.quantity;
  recomputeTotals(requisition);
  await requisition.save();

  if (previousQuantity !== data.quantity) {
    await recordRequisitionAudit({
      corporateId: corporate._id,
      actorUserId: user._id,
      requisitionId: requisition._id,
      requisitionName: requisition.name,
      action: "requisition.line_quantity_changed",
      changes: [
        {
          field: "quantity",
          from: previousQuantity,
          to: data.quantity,
        },
      ],
      metadata: {
        productId,
        productName: line.name,
      },
    });
  }

  return await toPublicRequisition(requisition);
}

export async function removeCorporateRequisitionLine(
  req: Request,
  requisitionId: string,
  productId: string,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.manage",
  );

  if (!Types.ObjectId.isValid(productId)) {
    throw new AppError("Line not found", 404);
  }

  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  const lineIndex = requisition.lines.findIndex(
    (line) => String(line.productId) === productId,
  );
  if (lineIndex < 0) {
    throw new AppError("Line not found", 404);
  }

  const [removed] = requisition.lines.splice(lineIndex, 1);
  recomputeTotals(requisition);
  await requisition.save();

  await recordRequisitionAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.line_removed",
    metadata: {
      productId,
      productName: removed?.name ?? "",
      quantity: removed?.quantity ?? null,
    },
  });

  return await toPublicRequisition(requisition);
}

export async function submitCorporateRequisition(
  req: Request,
  requisitionId: string,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "cart.submit",
  );
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );
  assertDraft(requisition);

  if (requisition.lines.length === 0) {
    throw new AppError("Add at least one item before submitting", 400);
  }

  const branch = await BranchModel.findOne({
    _id: requisition.branchId,
    corporateId: corporate._id,
    status: "active",
  });
  if (!branch) {
    throw new AppError("Delivery branch is inactive or missing", 400);
  }

  requisition.branchName = branch.name;
  requisition.status = "pending_approval";
  requisition.submittedAt = new Date();
  requisition.decidedAt = null;
  requisition.decidedByUserId = null;
  requisition.decisionNote = "";
  requisition.rejectionReason = null;
  requisition.rejectionDetails = "";

  await requisition.save();

  await recordRequisitionAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: requisition._id,
    requisitionName: requisition.name,
    action: "requisition.submitted",
    changes: [
      {
        field: "status",
        from: "draft",
        to: "pending_approval",
      },
    ],
    metadata: {
      itemCount: requisition.itemCount,
      estimatedTotal: requisition.estimatedTotal,
    },
  });

  return await toPublicRequisition(requisition);
}

export async function approveCorporateRequisition(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "approvals.approve",
  );
  const data = approveRequisitionSchema.parse(input ?? {});
  const requisition = await findRequisitionOrThrow(
    corporate._id,
    requisitionId,
  );

  if (
    requisition.status !== "pending_approval" &&
    !(requisition.status === "approved" && requisition.invoiceId)
  ) {
    throw new AppError("Only pending requisitions can be approved", 400);
  }

  const { requisition: approved, invoice, created } =
    await issueInvoiceOnApprove({
      corporateId: corporate._id,
      actorUserId: user._id,
      corporateBusinessName: corporate.businessName,
      requisition,
      approvalNote: data.note,
    });

  if (created) {
    await recordRequisitionAudit({
      corporateId: corporate._id,
      actorUserId: user._id,
      requisitionId: approved._id,
      requisitionName: approved.name,
      action: "requisition.approved",
      changes: [
        {
          field: "status",
          from: "pending_approval",
          to: "approved",
        },
        {
          field: "invoiceId",
          from: null,
          to: String(invoice._id),
        },
      ],
      metadata: {
        decisionNote: data.note,
        invoiceId: String(invoice._id),
        invoiceNumber: invoice.invoiceNumber,
        invoiceTotal: invoice.total,
      },
    });

    await recordAuditEvent({
      corporateId: corporate._id,
      module: "procurement",
      action: "invoice.issued",
      actor: { type: "user", id: user._id },
      resource: {
        type: "invoice",
        id: invoice._id,
        displayName: invoice.invoiceNumber,
      },
      metadata: {
        requisitionId: String(approved._id),
        requisitionName: approved.name,
        total: invoice.total,
      },
    });
  }

  return {
    requisition: await toPublicRequisition(approved),
    invoice: toPublicInvoice(invoice),
  };
}

export async function rejectCorporateRequisition(
  req: Request,
  requisitionId: string,
  input: unknown,
) {
  const { corporate, user } = await requireCorporatePermission(
    req,
    "approvals.approve",
  );
  const data = rejectRequisitionSchema.parse(input ?? {});

  if (!Types.ObjectId.isValid(requisitionId)) {
    throw new AppError("Requisition not found", 404);
  }

  const decisionNote = formatRejectionDecisionNote(data.reason, data.details);
  const decidedAt = new Date();

  // Conditional write — never overwrite an approved requisition (approve race).
  const rejected = await RequisitionModel.findOneAndUpdate(
    {
      _id: requisitionId,
      corporateId: corporate._id,
      status: "pending_approval",
    },
    {
      $set: {
        status: "rejected",
        decidedAt,
        decidedByUserId: user._id,
        rejectionReason: data.reason,
        rejectionDetails: data.details,
        decisionNote,
      },
    },
    { new: true },
  );

  if (!rejected) {
    const existing = await findRequisitionOrThrow(
      corporate._id,
      requisitionId,
    );
    if (existing.status === "approved" && existing.orderId) {
      throw new AppError(
        "This requisition was already approved and an order was created",
        409,
      );
    }
    throw new AppError("Only pending requisitions can be rejected", 400);
  }

  await recordRequisitionAudit({
    corporateId: corporate._id,
    actorUserId: user._id,
    requisitionId: rejected._id,
    requisitionName: rejected.name,
    action: "requisition.rejected",
    changes: [
      {
        field: "status",
        from: "pending_approval",
        to: "rejected",
      },
    ],
    metadata: {
      rejectionReason: data.reason,
      rejectionDetails: data.details,
      decisionNote,
    },
  });

  return await toPublicRequisition(rejected);
}

export async function listCorporateRequisitionActivity(
  req: Request,
  requisitionId: string,
) {
  const { corporate } = await requireCorporatePermission(req, [
    "cart.manage",
    "cart.submit",
    "approvals.view",
    "approvals.approve",
  ]);

  // Same visibility as requisition detail: anyone who can open it can see activity.
  await findRequisitionOrThrow(corporate._id, requisitionId);

  const events = await listResourceAuditEvents({
    corporateId: corporate._id,
    resourceType: "requisition",
    resourceId: requisitionId,
    limit: 100,
  });

  const peopleByUserId = await loadPeopleByUserId(
    events.map((event) => (event.actorId ? String(event.actorId) : null)),
  );

  const items: PublicRequisitionActivityEvent[] = events.map((event) => ({
    id: String(event._id),
    occurredAt: event.occurredAt.toISOString(),
    action: event.action,
    actor: personFromMap(
      event.actorId ? String(event.actorId) : null,
      peopleByUserId,
    ),
    resourceDisplayName: event.resourceDisplayName ?? "",
    changes: (event.changes ?? []).map((change) => ({
      field: change.field,
      from: change.from ?? null,
      to: change.to ?? null,
    })),
    metadata:
      event.metadata &&
      typeof event.metadata === "object" &&
      !Array.isArray(event.metadata)
        ? (event.metadata as Record<string, unknown>)
        : {},
  }));

  return { items };
}
