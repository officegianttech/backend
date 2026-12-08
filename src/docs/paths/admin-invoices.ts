import type { OpenAPIV3 } from "openapi-types";

export const adminInvoicePaths: OpenAPIV3.PathsObject = {
  "/admin/invoices": {
    get: {
      tags: ["Admin · Invoices"],
      summary: "List invoices",
      description:
        "Paginated corporate invoices for back-office. Each item includes line items so preview can use the list payload. Overdue is derived (unpaid past dueDate). Filter by stored status, overdue, corporate, and issued date. Search invoice number, bill-to, or corporate name.",
      operationId: "listAdminInvoices",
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
            enum: ["unpaid", "paid", "cancelled", "overdue"],
          },
        },
        {
          name: "sort",
          in: "query",
          required: false,
          schema: {
            type: "string",
            enum: [
              "issued-newest",
              "issued-oldest",
              "total-high",
              "total-low",
            ],
            default: "issued-newest",
          },
        },
        {
          name: "q",
          in: "query",
          required: false,
          schema: { type: "string" },
          description:
            "Search invoice number, bill-to name/city/state, or corporate name",
        },
        {
          name: "corporateId",
          in: "query",
          required: false,
          schema: { type: "string" },
        },
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive issuedAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive issuedAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description: "Paginated invoices",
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
  "/admin/invoices/metrics": {
    get: {
      tags: ["Admin · Invoices"],
      summary: "Invoice metrics",
      operationId: "getAdminInvoiceMetrics",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "from",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive issuedAt start (YYYY-MM-DD)",
        },
        {
          name: "to",
          in: "query",
          required: false,
          schema: { type: "string", format: "date" },
          description: "Inclusive issuedAt end (YYYY-MM-DD)",
        },
      ],
      responses: {
        "200": {
          description:
            "Invoice metrics buckets (all, unpaid, paid, overdue). Cancelled is omitted from the strip.",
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
  "/admin/invoices/{invoiceId}": {
    get: {
      tags: ["Admin · Invoices"],
      summary: "Get invoice",
      description:
        "Invoice document for back-office preview, including line items and bill-to.",
      operationId: "getAdminInvoice",
      security: [{ StaffSession: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Invoice with lines",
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
};
