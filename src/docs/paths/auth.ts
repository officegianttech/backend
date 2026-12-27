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
                phoneCountryCode: {
                  type: "string",
                  example: "+234",
                  description: "E.164 country calling code, including +",
                },
                phone: {
                  type: "string",
                  example: "8012345678",
                  description: "National number without country code",
                },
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
  "/auth/confirm-email": {
    post: {
      tags: ["Auth"],
      summary: "Confirm marketplace email from welcome link",
      operationId: "confirmEmail",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["token"],
              properties: {
                token: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Email confirmed",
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
  "/auth/confirm-email/resend": {
    post: {
      tags: ["Auth"],
      summary: "Resend marketplace welcome confirmation email",
      operationId: "resendEmailConfirmation",
      security: [{ VendorSession: [] }],
      responses: {
        "200": {
          description: "Confirmation email sent or already confirmed",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessEnvelope" },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "429": { description: "Resend cooldown" },
      },
    },
  },
  "/auth/password/forgot": {
    post: {
      tags: ["Auth"],
      summary: "Request a password reset code",
      operationId: "requestPasswordReset",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email"],
              properties: {
                email: { type: "string", format: "email" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description:
            "Always returned for a valid email so account existence is not leaked",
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
  "/auth/password/verify": {
    post: {
      tags: ["Auth"],
      summary: "Verify password reset code",
      operationId: "verifyPasswordResetCode",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "code"],
              properties: {
                email: { type: "string", format: "email" },
                code: { type: "string", example: "482193" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Code confirmed; short-lived reset token returned",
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
  "/auth/password/reset": {
    post: {
      tags: ["Auth"],
      summary: "Set a new password with a reset token",
      operationId: "resetPassword",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["resetToken", "password"],
              properties: {
                resetToken: { type: "string" },
                password: { type: "string", format: "password", minLength: 8 },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Password updated; sessions revoked; no login cookie",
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
