import type { OpenAPIV3 } from "openapi-types";

export const inquiryPaths: OpenAPIV3.PathsObject = {
  "/inquiries": {
    post: {
      tags: ["Inquiries"],
      summary: "Submit a demo inquiry",
      description:
        "Public lead capture from Book a demo. Saves the inquiry and emails an acknowledgement. Does not create an account.",
      operationId: "createInquiry",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["firstName", "lastName", "email", "hearAboutUs"],
              properties: {
                firstName: { type: "string", example: "Ada" },
                lastName: { type: "string", example: "Okeke" },
                email: {
                  type: "string",
                  format: "email",
                  example: "ada.okeke@acme.ng",
                },
                phone: { type: "string", example: "08001234567" },
                company: { type: "string", example: "Acme Limited" },
                hearAboutUs: {
                  type: "string",
                  enum: [
                    "search_engine",
                    "social_media",
                    "referral",
                    "email_newsletter",
                    "other",
                  ],
                },
                newsletter: {
                  type: "boolean",
                  default: false,
                  description:
                    "Whether the person opted in to the Office Giant newsletter.",
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Inquiry saved",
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
