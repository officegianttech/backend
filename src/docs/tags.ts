import type { OpenAPIV3 } from "openapi-types";

export const tags: OpenAPIV3.TagObject[] = [
  {
    name: "Health",
    description: "Service liveness checks",
  },
  {
    name: "Auth",
    description: "Vendor / marketplace authentication",
  },
  {
    name: "Staff Auth",
    description: "Back-office staff authentication",
  },
  {
    name: "Admin · Staff",
    description: "Staff member and invite management",
  },
  {
    name: "Admin · Roles",
    description: "Roles and permission catalog",
  },
  {
    name: "Admin · Vendors",
    description: "Vendor review and account actions",
  },
  {
    name: "Admin · Categories",
    description: "Platform category administration",
  },
  {
    name: "Admin · Products",
    description: "Product listing review queue",
  },
  {
    name: "Admin · Orders",
    description: "Marketplace order monitoring",
  },
  {
    name: "Admin · Invoices",
    description: "Corporate invoice monitoring and overpayment visibility",
  },
  {
    name: "Categories",
    description: "Public / vendor category taxonomy",
  },
  {
    name: "Catalog",
    description: "Shared catalog lookups (sell units, etc.)",
  },
  {
    name: "Marketplace",
    description: "Buyer-facing product catalog and categories",
  },
  {
    name: "Inquiries",
    description: "Public demo and sales inquiries",
  },
  {
    name: "Newsletter",
    description: "Public marketplace newsletter sign-up",
  },
  {
    name: "Vendor · Onboarding",
    description: "Vendor onboarding profile and submission",
  },
  {
    name: "Vendor · Products",
    description: "Vendor product catalog management",
  },
  {
    name: "Vendor · Uploads",
    description: "Presigned upload URLs for product media",
  },
  {
    name: "Banks",
    description: "Bank list and account resolution (Paystack)",
  },
  {
    name: "Corporate · Roles",
    description: "Corporate workspace roles and permission catalog",
  },
  {
    name: "Corporate · Branches",
    description: "Corporate delivery branches and primary location",
  },
  {
    name: "Corporate · Requisitions",
    description: "Named purchase intents, line items, submit and approve",
  },
  {
    name: "Corporate · Orders",
    description:
      "Buyer orders created from approved requisitions (one order, per-vendor fulfillments)",
  },
];
