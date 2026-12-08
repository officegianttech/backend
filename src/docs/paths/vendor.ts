import type { OpenAPIV3 } from "openapi-types";

export const vendorPaths: OpenAPIV3.PathsObject = {
  "/vendors/me/onboarding": {
    get: {
      tags: ["Vendor · Onboarding"],
      summary: "Get onboarding draft",
      operationId: "getOnboarding",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Onboarding state",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      tags: ["Vendor · Onboarding"],
      summary: "Save onboarding draft",
      operationId: "saveOnboarding",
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
          description: "Draft saved",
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
  "/vendors/me/onboarding/submit": {
    post: {
      tags: ["Vendor · Onboarding"],
      summary: "Submit onboarding for review",
      operationId: "submitOnboarding",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Submitted for review",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/vendors/me/onboarding/reopen": {
    post: {
      tags: ["Vendor · Onboarding"],
      summary: "Reopen onboarding for edits",
      operationId: "reopenOnboarding",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Onboarding reopened",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/banks": {
    get: {
      tags: ["Banks"],
      summary: "List Nigerian banks",
      operationId: "listBanks",
      responses: {
        "200": {
          description: "Bank list from Paystack",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
  "/banks/resolve": {
    get: {
      tags: ["Banks"],
      summary: "Resolve bank account name",
      operationId: "resolveBankAccount",
      parameters: [
        {
          name: "accountNumber",
          in: "query",
          required: true,
          schema: { type: "string" },
        },
        {
          name: "bankCode",
          in: "query",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Resolved account",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
      },
    },
  },
};
