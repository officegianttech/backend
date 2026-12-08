import { Router } from "express";
import { healthRouter } from "../../features/health/routes/health-routes.js";
import { authRouter } from "../../modules/identity/routes/auth-routes.js";
import { staffAuthRouter } from "../../modules/identity/routes/staff-auth-routes.js";
import {
  adminPermissionRouter,
  adminRoleRouter,
} from "../../modules/identity/routes/admin-role-routes.js";
import { adminStaffRouter } from "../../modules/identity/routes/admin-staff-routes.js";
import { adminCategoryRouter } from "../../modules/catalog/routes/admin-category-routes.js";
import { adminProductRouter } from "../../modules/catalog/routes/admin-product-routes.js";
import { categoryRouter } from "../../modules/catalog/routes/category-routes.js";
import { catalogUnitsRouter } from "../../modules/catalog/routes/catalog-units-routes.js";
import { marketplaceRouter } from "../../modules/catalog/routes/marketplace-routes.js";
import { inquiryRouter } from "../../modules/inquiries/routes/inquiry-routes.js";
import { newsletterRouter } from "../../modules/newsletter/routes/newsletter-routes.js";
import { productRouter } from "../../modules/catalog/routes/product-routes.js";
import { adminCorporateRouter } from "../../modules/organizations/routes/admin-corporate-routes.js";
import { adminVendorRouter } from "../../modules/organizations/routes/admin-vendor-routes.js";
import { corporateBranchesRouter } from "../../modules/organizations/routes/corporate-branches-routes.js";
import { corporateMembersRouter } from "../../modules/organizations/routes/corporate-members-routes.js";
import { corporateOnboardingRouter } from "../../modules/organizations/routes/corporate-onboarding-routes.js";
import {
  corporatePermissionRouter,
  corporateRoleRouter,
} from "../../modules/organizations/routes/corporate-role-routes.js";
import { onboardingRouter } from "../../modules/organizations/routes/onboarding-routes.js";
import { corporateApprovalsRouter } from "../../modules/procurement/routes/corporate-approvals-routes.js";
import { corporateInvoicesRouter } from "../../modules/procurement/routes/corporate-invoices-routes.js";
import { adminInvoiceRouter } from "../../modules/procurement/routes/admin-invoice-routes.js";
import { adminOrderRouter } from "../../modules/procurement/routes/admin-order-routes.js";
import { corporateOrdersRouter } from "../../modules/procurement/routes/corporate-orders-routes.js";
import { corporateRequisitionsRouter } from "../../modules/procurement/routes/corporate-requisitions-routes.js";
import { bankRouter } from "../../modules/payments/routes/bank-routes.js";
import { paystackWebhookRouter } from "../../modules/payments/routes/paystack-webhook-routes.js";
import { uploadRouter } from "../../modules/storage/routes/upload-routes.js";
import { adminUploadRouter } from "../../modules/storage/routes/admin-upload-routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/webhooks/paystack", paystackWebhookRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/auth/staff", staffAuthRouter);
apiRouter.use("/admin/permissions", adminPermissionRouter);
apiRouter.use("/admin/roles", adminRoleRouter);
apiRouter.use("/admin/staff", adminStaffRouter);
apiRouter.use("/admin/vendors", adminVendorRouter);
apiRouter.use("/admin/corporates", adminCorporateRouter);
apiRouter.use("/admin/categories", adminCategoryRouter);
apiRouter.use("/admin/products", adminProductRouter);
apiRouter.use("/admin/uploads", adminUploadRouter);
apiRouter.use("/admin/orders", adminOrderRouter);
apiRouter.use("/admin/invoices", adminInvoiceRouter);
apiRouter.use("/categories", categoryRouter);
apiRouter.use("/catalog/units", catalogUnitsRouter);
apiRouter.use("/marketplace", marketplaceRouter);
apiRouter.use("/inquiries", inquiryRouter);
apiRouter.use("/newsletter", newsletterRouter);
apiRouter.use("/corporate", corporateOnboardingRouter);
apiRouter.use("/corporate/branches", corporateBranchesRouter);
apiRouter.use("/corporate/requisitions", corporateRequisitionsRouter);
apiRouter.use("/corporate/approvals", corporateApprovalsRouter);
apiRouter.use("/corporate/orders", corporateOrdersRouter);
apiRouter.use("/corporate/invoices", corporateInvoicesRouter);
apiRouter.use("/corporate/members", corporateMembersRouter);
apiRouter.use("/corporate/roles", corporateRoleRouter);
apiRouter.use("/corporate/permissions", corporatePermissionRouter);
apiRouter.use("/vendors/me/onboarding", onboardingRouter);
apiRouter.use("/vendors/me/products", productRouter);
apiRouter.use("/vendors/me/uploads", uploadRouter);
apiRouter.use("/banks", bankRouter);
