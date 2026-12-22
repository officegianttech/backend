import type { OpenAPIV3 } from "openapi-types";

export const marketplacePaths: OpenAPIV3.PathsObject = {
  "/marketplace/categories": {
    get: {
      tags: ["Marketplace"],
      summary: "List marketplace category tree",
      operationId: "listMarketplaceCategories",
      responses: {
        "200": {
          description: "Active category groups with L2 children",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
  "/marketplace/products": {
    get: {
      tags: ["Marketplace"],
      summary: "List active marketplace products",
      operationId: "listMarketplaceProducts",
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search name, brand, SKU, or description",
        },
        {
          name: "categoryId",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "L1 or L2 category id",
        },
        {
          name: "brand",
          in: "query",
          required: false,
          schema: { type: "string" },
        },
        {
          name: "minPrice",
          in: "query",
          required: false,
          schema: { type: "number" },
        },
        {
          name: "maxPrice",
          in: "query",
          required: false,
          schema: { type: "number" },
        },
        {
          name: "maxLeadTimeDays",
          in: "query",
          required: false,
          schema: { type: "integer" },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: ["newest", "name-asc", "name-desc", "price-low", "price-high"],
          },
        },
      ],
      responses: {
        "200": {
          description:
            "Paginated active Office Giant catalog products (1P and sourced; partners are not exposed)",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
  "/marketplace/products/{productId}": {
    get: {
      tags: ["Marketplace"],
      summary: "Get a marketplace product",
      operationId: "getMarketplaceProduct",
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
          description: "Active product detail",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/marketplace/checkout": {
    post: {
      tags: ["Marketplace"],
      summary: "Start marketplace checkout and Paystack payment",
      operationId: "createMarketplaceCheckout",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Paystack authorization URL and quoted totals",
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
    get: {
      tags: ["Marketplace"],
      summary: "Verify marketplace checkout by Paystack reference",
      operationId: "getMarketplaceCheckout",
      security: [{ VendorSession: [] }],
      parameters: [
        {
          name: "reference",
          in: "query",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Checkout status and order when paid",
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
  "/marketplace/orders/track": {
    post: {
      tags: ["Marketplace"],
      summary: "Track a marketplace order by number and checkout email",
      operationId: "trackMarketplaceOrder",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["orderNumber", "email"],
              properties: {
                orderNumber: { type: "string" },
                email: { type: "string", format: "email" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description:
            "Order details and customer timeline derived from payment, order, and deliveries",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
};
