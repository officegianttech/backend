import type { Express } from "express";
import swaggerUi from "swagger-ui-express";
import { env } from "../shared/config/env.js";
import { buildOpenApiDocument } from "./openapi.js";

const DOCS_PATH = "/api/docs";
const SPEC_PATH = "/api/docs.json";

/**
 * Mounts OpenAPI JSON + Swagger UI.
 * Disabled in production unless ENABLE_API_DOCS=true.
 */
export function setupSwagger(app: Express) {
  const enabled =
    env.NODE_ENV !== "production" || process.env.ENABLE_API_DOCS === "true";

  if (!enabled) return;

  const document = buildOpenApiDocument();

  app.get(SPEC_PATH, (_req, res) => {
    res.json(document);
  });

  app.use(
    DOCS_PATH,
    swaggerUi.serve,
    swaggerUi.setup(document, {
      customSiteTitle: "Office Giant API Docs",
      customCss: ".swagger-ui .topbar { display: none }",
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        docExpansion: "list",
        filter: true,
        tagsSorter: "alpha",
        operationsSorter: "alpha",
      },
    }),
  );

  console.log(`API docs available at http://localhost:${env.PORT}${DOCS_PATH}`);
}

export { DOCS_PATH, SPEC_PATH };
