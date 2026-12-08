import type { OpenAPIV3 } from "openapi-types";

/** Remaining catalog / vendor product routes (expand schemas as needed). */
export const catalogPaths: OpenAPIV3.PathsObject = {
  "/catalog/units": {
    get: {
      tags: ["Catalog"],
      summary: "List sell units",
      operationId: "listCatalogUnits",
      responses: {
        "200": {
          description: "Allowed product sell units",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
  "/categories": {
    get: {
      tags: ["Categories"],
      summary: "List active category tree",
      operationId: "listCategories",
      responses: {
        "200": {
          description: "Category groups with L2 children",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
  "/admin/categories": {
    get: {
      tags: ["Admin · Categories"],
      summary: "List categories (admin)",
      operationId: "listAdminCategories",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "status",
          in: "query",
          required: false,
          schema: { type: "string", enum: ["active", "archived"] },
        },
        {
          name: "level",
          in: "query",
          required: false,
          schema: { type: "integer", enum: [1, 2] },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "tree",
              "name-asc",
              "name-desc",
              "updated-newest",
              "updated-oldest",
            ],
            default: "tree",
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search name or slug",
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
          description: "Paginated categories",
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
  "/admin/categories/metrics": {
    get: {
      tags: ["Admin · Categories"],
      summary: "Category metrics",
      operationId: "getAdminCategoryMetrics",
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
          description: "Category metrics buckets with MoM and series",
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
  "/admin/categories/{categoryId}/status": {
    patch: {
      tags: ["Admin · Categories"],
      summary: "Activate or archive a category",
      operationId: "updateAdminCategoryStatus",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "categoryId",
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
              type: "object",
              required: ["status"],
              properties: {
                status: { type: "string", enum: ["active", "archived"] },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Category status updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/vendors/me/products": {
    get: {
      tags: ["Vendor · Products"],
      summary: "List my products",
      operationId: "listVendorProducts",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Vendor product list",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    post: {
      tags: ["Vendor · Products"],
      summary: "Create product",
      description: "Creates a listing in `inactive` status.",
      operationId: "createVendorProduct",
      security: [{ VendorSession: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "201": {
          description: "Product created",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/vendors/me/products/{productId}": {
    get: {
      tags: ["Vendor · Products"],
      summary: "Get product",
      operationId: "getVendorProduct",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "productId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Product detail",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      tags: ["Vendor · Products"],
      summary: "Update product",
      description:
        "Material field changes on an `active` listing move it to `pending_review`.",
      operationId: "updateVendorProduct",
      security: [{ VendorSession: [] }],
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
            schema: { type: "object", additionalProperties: true },
          },
        },
      },
      responses: {
        "200": {
          description: "Product updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/vendors/me/products/{productId}/status": {
    patch: {
      tags: ["Vendor · Products"],
      summary: "Deactivate product",
      operationId: "deactivateVendorProduct",
      security: [{ VendorSession: [] }],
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
              type: "object",
              required: ["status"],
              properties: {
                status: { type: "string", enum: ["inactive"] },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Product deactivated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/vendors/me/products/{productId}/stock": {
    patch: {
      tags: ["Vendor · Products"],
      summary: "Update stock",
      operationId: "setVendorProductStock",
      security: [{ VendorSession: [] }],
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
              type: "object",
              required: ["stock"],
              properties: {
                stock: { type: "integer", minimum: 0 },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Stock updated",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/vendors/me/products/{productId}/submit": {
    post: {
      tags: ["Vendor · Products"],
      summary: "Submit product for review",
      description: "Allowed from `inactive` or `rejected`.",
      operationId: "submitVendorProduct",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "productId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Submitted; status is `pending_review`",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/vendors/me/uploads/presign": {
    post: {
      tags: ["Vendor · Uploads"],
      summary: "Presign product image upload",
      operationId: "presignVendorUpload",
      security: [{ VendorSession: [] }],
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
      },
    },
  },
};
