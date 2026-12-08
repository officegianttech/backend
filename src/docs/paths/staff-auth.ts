import type { OpenAPIV3 } from "openapi-types";

export const staffAuthPaths: OpenAPIV3.PathsObject = {
  "/auth/staff/login": {
    post: {
      tags: ["Staff Auth"],
      summary: "Staff login",
      operationId: "loginStaff",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: { type: "string", format: "email" },
                password: { type: "string", format: "password" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Login successful; staff session cookie set",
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
  "/auth/staff/accept-invite": {
    post: {
      tags: ["Staff Auth"],
      summary: "Accept staff invite and set password",
      operationId: "acceptStaffInvite",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["token", "password"],
              properties: {
                token: { type: "string" },
                password: { type: "string", format: "password", minLength: 8 },
                firstName: { type: "string" },
                lastName: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Account activated; staff session cookie set",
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
  "/auth/staff/me": {
    get: {
      tags: ["Staff Auth"],
      summary: "Current staff session",
      operationId: "getStaffSession",
      security: [{ StaffSession: [] }],
      responses: {
        "200": {
          description: "Current staff profile, role, and permissions",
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
  "/auth/staff/logout": {
    post: {
      tags: ["Staff Auth"],
      summary: "Staff logout",
      operationId: "logoutStaff",
      security: [{ StaffSession: [] }],
      responses: {
        "200": {
          description: "Staff session cleared",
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
