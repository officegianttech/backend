import type { OpenAPIV3 } from "openapi-types";

export const newsletterPaths: OpenAPIV3.PathsObject = {
  "/newsletter": {
    post: {
      tags: ["Newsletter"],
      summary: "Subscribe to the shop newsletter",
      description:
        "Public email capture from the marketplace. Saves the address. Does not create an account.",
      operationId: "subscribeNewsletter",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "ada.okeke@acme.ng",
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Subscription saved",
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
