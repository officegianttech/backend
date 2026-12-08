import type { OpenAPIV3 } from "openapi-types";

export const adminProductPaths: OpenAPIV3.PathsObject = {
  "/admin/products": {
    get: {
      tags: ["Admin · Products"],
      summary: "List products for review",
      description:
        "Paginated product list for back-office. Filter by lifecycle status.",
      operationId: "listAdminProducts",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "status",
          in: "query",
          schema: { $ref: "#/components/schemas/ProductStatus" },
        },
        {
          name: "sort",
          in: "query",
          schema: {
            type: "string",
            enum: [
              "updated-newest",
              "updated-oldest",
              "name-asc",
              "name-desc",
              "price-high",
              "price-low",
            ],
            default: "updated-newest",
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search name, brand, or SKU",
        },
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Paginated products",
          content: {
            "application/json": {
              schema: {
                allOf: [
                  { $ref: "#/components/schemas/SuccessEnvelope" },
                  {
                    type: "object",
                    properties: {
                      data: {
                        allOf: [
                          { $ref: "#/components/schemas/PaginationMeta" },
                          {
                            type: "object",
                            properties: {
                              items: {
                                type: "array",
                                items: {
                                  $ref: "#/components/schemas/AdminProduct",
                                },
                              },
                            },
                          },
                        ],
                      },
                    },
                  },
                ],
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      tags: ["Admin · Products"],
      summary: "Create a first-party listing",
      description:
        "Requires `products.manage`. Creates an Office Giant listing (`vendorId` null). `intent: draft` → `inactive`; `intent: publish` → `active` immediately (no vendor review).",
      operationId: "createAdminProduct",
      security: [{ StaffSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["intent"],
              properties: {
                intent: { type: "string", enum: ["draft", "publish"] },
              },
              additionalProperties: true,
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Listing created",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/admin/uploads/presign": {
    post: {
      tags: ["Admin · Products"],
      summary: "Presign first-party product image upload",
      operationId: "presignAdminUpload",
      security: [{ StaffSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "200": {
          description: "Presigned upload URL",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/admin/products/metrics": {
    get: {
      tags: ["Admin · Products"],
      summary: "Product metrics",
      operationId: "getAdminProductMetrics",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive createdAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Product metrics buckets with MoM and series",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/admin/products/{productId}/review": {
    post: {
      tags: ["Admin · Products"],
      summary: "Approve or reject a listing",
      description:
        "Requires `products.review`. Only `pending_review` listings can be reviewed. Approve → `active`; reject → `rejected` with a structured reason (details required when reason is `other`).",
      operationId: "reviewAdminProduct",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "productId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              oneOf: [
                {
                  type: "object",
                  required: ["action"],
                  properties: {
                    action: { type: "string", enum: ["approve"] },
                  },
                },
                {
                  type: "object",
                  required: ["action", "reason"],
                  properties: {
                    action: { type: "string", enum: ["reject"] },
                    reason: {
                      $ref: "#/components/schemas/ProductRejectReason",
                    },
                    note: {
                      type: "string",
                      description:
                        "Optional details for the vendor. Required when reason is `other`.",
                    },
                  },
                },
              ],
            },
            examples: {
              approve: {
                summary: "Approve listing",
                value: { action: "approve" },
              },
              reject: {
                summary: "Reject listing",
                value: {
                  action: "reject",
                  reason: "unclear_images",
                  note: "Please upload higher-resolution photos of the product.",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Listing reviewed",
          content: {
            "application/json": {
              schema: {
                allOf: [
                  { $ref: "#/components/schemas/SuccessEnvelope" },
                  {
                    type: "object",
                    properties: {
                      data: { $ref: "#/components/schemas/AdminProduct" },
                    },
                  },
                ],
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
};
