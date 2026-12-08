import type { OpenAPIV3 } from "openapi-types";

export const adminOrderPaths: OpenAPIV3.PathsObject = {
  "/admin/orders": {
    get: {
      tags: ["Admin · Orders"],
      summary: "List orders",
      description:
        "Paginated marketplace orders for back-office. Each item includes deliveryAddress, money totals, buyer/corporate summaries, and fulfillmentCount (full fulfillments stay on detail when added). Filter by status, buyer type, and placed date.",
      operationId: "listAdminOrders",
      security: [{ StaffSession: [] }],
      parameters: [
        { $ref: "#/components/parameters/Page" },
        { $ref: "#/components/parameters/Limit" },
        {
          name: "status",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "processing",
              "partially_fulfilled",
              "fulfilled",
              "cancelled",
            ],
          },
        },
        {
          name: "buyerType",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: ["corporate", "individual"],
          },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "placed-newest",
              "placed-oldest",
              "total-high",
              "total-low",
            ],
            default: "placed-newest",
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description: "Search order number, delivery city, state, or phone",
        },
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive placedAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive placedAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Paginated orders",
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
  "/admin/orders/metrics": {
    get: {
      tags: ["Admin · Orders"],
      summary: "Order metrics",
      operationId: "getAdminOrderMetrics",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive placedAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive placedAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description:
            "Order metrics buckets (all, processing, partiallyFulfilled, fulfilled)",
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
  "/admin/orders/{orderId}": {
    get: {
      tags: ["Admin · Orders"],
      summary: "Get order",
      description:
        "Order document for back-office detail, including fulfillment packages (vendor identity included), last-mile delivery batches, and linked invoice when present.",
      operationId: "getAdminOrder",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "orderId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Order with fulfillments",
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
  "/admin/orders/{orderId}/deliveries": {
    post: {
      tags: ["Admin · Orders"],
      summary: "Create delivery batch",
      description:
        "Creates a last-mile delivery batch from remaining fulfillment quantities. Does not assign a rider.",
      operationId: "createAdminDelivery",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "orderId",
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
              required: ["lines"],
              properties: {
                lines: {
                  type: "array",
                  minItems: 1,
                  items: {
                    type: "object",
                    required: ["fulfillmentId", "productId", "quantity"],
                    properties: {
                      fulfillmentId: { type: "string" },
                      productId: { type: "string" },
                      quantity: { type: "integer", minimum: 1 },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Created delivery batch",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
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
