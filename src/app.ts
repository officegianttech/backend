import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { DOCS_PATH, setupSwagger } from "./docs/setup.js";
import { env } from "./shared/config/env.js";
import { isAllowedCorsOrigin } from "./shared/http/cors-origins.js";
import {
  errorHandler,
  notFoundHandler,
} from "./shared/middleware/error-handler.js";
import { apiRouter } from "./shared/routes/index.js";

export function createApp() {
  const app = express();

  const docsEnabled =
    env.NODE_ENV !== "production" || process.env.ENABLE_API_DOCS === "true";

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      // Swagger UI needs inline styles/scripts when docs are mounted.
      contentSecurityPolicy: docsEnabled
        ? {
            directives: {
              defaultSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              scriptSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", "data:", "https:"],
            },
          }
        : undefined,
    }),
  );
  app.use((req, res, next) => {
    if (req.headers["access-control-request-private-network"] === "true") {
      res.setHeader("Access-Control-Allow-Private-Network", "true");
    }
    next();
  });
  app.use(
    cors({
      origin(origin, callback) {
        callback(
          null,
          isAllowedCorsOrigin(origin, env.corsOrigins, {
            allowLocalDev: env.NODE_ENV !== "production",
          }),
        );
      },
      credentials: true,
    }),
  );
  // Capture raw body for Paystack webhook HMAC verification.
  app.use(
    "/api/v1/webhooks/paystack",
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        (req as typeof req & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

  setupSwagger(app);

  app.get("/", (_req, res) => {
    res.json({
      success: true,
      message: "Office Giant API",
      docs: DOCS_PATH,
      health: "/api/v1/health",
    });
  });

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
