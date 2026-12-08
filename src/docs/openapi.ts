import type { OpenAPIV3 } from "openapi-types";
import { env } from "../shared/config/env.js";
import {
  parameters,
  responses,
  schemas,
  securitySchemes,
} from "./components.js";
import { paths } from "./paths/index.js";
import { tags } from "./tags.js";

export function buildOpenApiDocument(): OpenAPIV3.Document {
  return {
    openapi: "3.0.3",
    info: {
      title: "Office Giant API",
      version: "1.0.0",
      description: [
        "HTTP API for Office Giant marketplace, vendor portal, and back-office.",
        "",
        "## Authentication",
        "- **VendorSession** — `og_session` cookie (vendor / marketplace)",
        "- **StaffSession** — `og_staff_session` cookie (back-office)",
        "",
        "Use **Authorize** in Swagger UI after logging in via the auth endpoints",
        "(cookies are set by the API; enable credentials / same-site testing from local origins).",
        "",
        "## Response shape",
        "Successful responses use `{ success, message, data }`.",
        "Errors use `{ success: false, message, errors? }`.",
      ].join("\n"),
      contact: {
        name: "Office Giant Engineering",
      },
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}/api/v1`,
        description: "Local development",
      },
      {
        url: "/api/v1",
        description: "Current host",
      },
    ],
    tags,
    paths,
    components: {
      securitySchemes,
      schemas,
      responses,
      parameters,
    },
  };
}
