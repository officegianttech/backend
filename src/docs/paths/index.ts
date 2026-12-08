import type { OpenAPIV3 } from "openapi-types";
import { adminPaths } from "./admin.js";
import { adminInvoicePaths } from "./admin-invoices.js";
import { adminOrderPaths } from "./admin-orders.js";
import { adminProductPaths } from "./admin-products.js";
import { authPaths } from "./auth.js";
import { catalogPaths } from "./catalog.js";
import { healthPaths } from "./health.js";
import { marketplacePaths } from "./marketplace.js";
import { inquiryPaths } from "./inquiries.js";
import { newsletterPaths } from "./newsletter.js";
import { staffAuthPaths } from "./staff-auth.js";
import { corporatePaths } from "./corporate.js";
import { vendorPaths } from "./vendor.js";

export const paths: OpenAPIV3.PathsObject = {
  ...healthPaths,
  ...authPaths,
  ...staffAuthPaths,
  ...adminPaths,
  ...adminProductPaths,
  ...adminOrderPaths,
  ...adminInvoicePaths,
  ...catalogPaths,
  ...marketplacePaths,
  ...inquiryPaths,
  ...newsletterPaths,
  ...corporatePaths,
  ...vendorPaths,
};
