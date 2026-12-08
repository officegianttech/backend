import type { OpenAPIV3 } from "openapi-types";

const credentialsBody: OpenAPIV3.RequestBodyObject = {
  required: true,
  content: {
    "application/json": {
      schema: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password", minLength: 8 },
        },
      },
    },
  },
};

export const authPaths: OpenAPIV3.PathsObject = {
  "/auth/register/individual": {
    post: {
      tags: ["Auth"],
      summary: "Register individual marketplace buyer",
      operationId: "registerIndividual",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password", "firstName", "lastName"],
              properties: {
                email: { type: "string", format: "email" },
                password: { type: "string", format: "password", minLength: 8 },
                firstName: { type: "string" },
                lastName: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Account created; session cookie set",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/auth/register/vendor": {
    post: {
      tags: ["Auth"],
      summary: "Register vendor account",
      operationId: "registerVendor",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password", "tradingName", "firstName", "lastName"],
              properties: {
                email: { type: "string", format: "email" },
                password: { type: "string", format: "password", minLength: 8 },
                tradingName: { type: "string" },
                firstName: { type: "string" },
                lastName: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Account created; session cookie set",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/auth/register/corporate": {
    post: {
      tags: ["Auth"],
      summary: "Register corporate account",
      operationId: "registerCorporate",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: [
                "businessName",
                "cacNumber",
                "firstName",
                "lastName",
                "email",
                "password",
              ],
              properties: {
                businessName: { type: "string" },
                cacNumber: { type: "string" },
                firstName: { type: "string" },
                lastName: { type: "string" },
                email: { type: "string", format: "email" },
                password: { type: "string", format: "password", minLength: 8 },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Account created; session cookie set",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequest" },
        "409": { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/auth/login": {
    post: {
      tags: ["Auth"],
      summary: "Login (individual, vendor, or corporate)",
      operationId: "login",
      requestBody: credentialsBody,
      responses: {
        "200": {
          description: "Login successful; session cookie set",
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
  "/auth/me": {
    get: {
      tags: ["Auth"],
      summary: "Current marketplace session",
      operationId: "getCurrentSession",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Current user with vendor and/or corporate context",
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
  "/auth/corporate/welcome/dismiss": {
    post: {
      tags: ["Auth"],
      summary: "Dismiss corporate welcome modal",
      operationId: "dismissCorporateWelcome",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Welcome dismissed; updated session returned",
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
  "/auth/logout": {
    post: {
      tags: ["Auth"],
      summary: "Marketplace logout",
      operationId: "logout",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Session cleared",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
      },
    },
  },
};
