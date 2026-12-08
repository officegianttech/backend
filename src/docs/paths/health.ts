import type { OpenAPIV3 } from "openapi-types";

export const healthPaths: OpenAPIV3.PathsObject = {
  "/health": {
    get: {
      tags: ["Health"],
      summary: "Health check",
      description: "Returns service status for uptime monitoring.",
      operationId: "getHealth",
      responses: {
        "200": {
          description: "API is healthy",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "service", "status", "timestamp"],
                properties: {
                  success: { type: "boolean", example: true },
                  service: { type: "string", example: "officegiant-api" },
                  status: { type: "string", example: "ok" },
                  timestamp: { type: "string", format: "date-time" },
                },
              },
            },
          },
        },
      },
    },
  },
};
