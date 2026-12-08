import type { OpenAPIV3 } from "openapi-types";

export const securitySchemes: OpenAPIV3.ComponentsObject["securitySchemes"] = {
  VendorSession: {
    type: "apiKey",
    in: "cookie",
    name: "og_session",
    description: "Vendor / marketplace browser session cookie set on login.",
  },
  StaffSession: {
    type: "apiKey",
    in: "cookie",
    name: "og_staff_session",
    description: "Back-office staff session cookie set on staff login.",
  },
};

export const schemas: OpenAPIV3.ComponentsObject["schemas"] = {
  SuccessEnvelope: {
    type: "object",
    required: ["success", "message"],
    properties: {
      success: { type: "boolean", example: true },
      message: { type: "string" },
      data: {},
    },
  },
  ErrorEnvelope: {
    type: "object",
    required: ["success", "message"],
    properties: {
      success: { type: "boolean", example: false },
      message: { type: "string" },
      errors: {
        type: "object",
        additionalProperties: {
          type: "array",
          items: { type: "string" },
        },
        description: "Present for Zod validation failures.",
      },
    },
  },
  PaginationMeta: {
    type: "object",
    required: ["items", "page", "limit", "total", "totalPages"],
    properties: {
      items: { type: "array", items: {} },
      page: { type: "integer", minimum: 1, example: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, example: 10 },
      total: { type: "integer", minimum: 0, example: 42 },
      totalPages: { type: "integer", minimum: 1, example: 5 },
    },
  },
  ProductStatus: {
    type: "string",
    enum: ["inactive", "pending_review", "active", "rejected"],
    description: "Single product listing lifecycle status.",
  },
  ProductRejectReason: {
    type: "string",
    enum: [
      "unclear_images",
      "incorrect_category",
      "pricing_issue",
      "incomplete_description",
      "policy_violation",
      "other",
    ],
    description: "Structured rejection reason for a listing review.",
  },
  AdminProduct: {
    type: "object",
    required: [
      "id",
      "name",
      "brand",
      "sku",
      "images",
      "unitPrice",
      "stock",
      "status",
      "reviewReason",
      "reviewReasonLabel",
      "reviewNote",
      "vendor",
      "category",
      "createdAt",
      "updatedAt",
    ],
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      brand: { type: "string" },
      sku: { type: "string" },
      images: { type: "array", items: { type: "string", format: "uri" } },
      unitPrice: { type: "integer", description: "Whole Naira" },
      stock: { type: "integer" },
      status: { $ref: "#/components/schemas/ProductStatus" },
      reviewReason: {
        allOf: [{ $ref: "#/components/schemas/ProductRejectReason" }],
        nullable: true,
      },
      reviewReasonLabel: { type: "string", nullable: true },
      reviewNote: { type: "string", nullable: true },
      vendor: {
        type: "object",
        nullable: true,
        properties: {
          id: { type: "string" },
          tradingName: { type: "string" },
        },
      },
      category: {
        type: "object",
        nullable: true,
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          parentName: { type: "string", nullable: true },
        },
      },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
    },
  },
};

export const responses: OpenAPIV3.ComponentsObject["responses"] = {
  BadRequest: {
    description: "Validation or bad request",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorEnvelope" },
      },
    },
  },
  Unauthorized: {
    description: "Missing or invalid session",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorEnvelope" },
      },
    },
  },
  Forbidden: {
    description: "Authenticated but missing required permission",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorEnvelope" },
      },
    },
  },
  NotFound: {
    description: "Resource not found",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorEnvelope" },
      },
    },
  },
  Conflict: {
    description: "State conflict",
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorEnvelope" },
      },
    },
  },
};

export const parameters: OpenAPIV3.ComponentsObject["parameters"] = {
  Page: {
    name: "page",
    in: "query",
    schema: { type: "integer", minimum: 1, default: 1 },
  },
  Limit: {
    name: "limit",
    in: "query",
    schema: { type: "integer", minimum: 1, maximum: 100, default: 10 },
  },
};
