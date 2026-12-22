import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  createMarketplaceCheckout,
  getMarketplaceCheckoutByReference,
} from "../../procurement/services/marketplace-checkout-service.js";
import { trackMarketplaceOrder } from "../../procurement/services/marketplace-track-service.js";
import {
  getMarketplaceProduct,
  listMarketplaceCategories,
  listMarketplaceProducts,
} from "../services/marketplace-service.js";

export const marketplaceRouter = Router();

marketplaceRouter.get("/categories", async (_req, res) => {
  const groups = await listMarketplaceCategories();
  sendData(res, { groups }, "Categories retrieved");
});

marketplaceRouter.get("/products", async (req, res) => {
  const products = await listMarketplaceProducts(
    req.query as Record<string, unknown>,
  );
  sendData(res, products, "Success");
});

marketplaceRouter.get("/products/:productId", async (req, res) => {
  const product = await getMarketplaceProduct(req.params.productId);
  sendData(res, product, "Success");
});

marketplaceRouter.post("/checkout", async (req, res) => {
  const result = await createMarketplaceCheckout(req);
  sendData(res, result, "Checkout started");
});

marketplaceRouter.get("/checkout", async (req, res) => {
  const result = await getMarketplaceCheckoutByReference(req);
  sendData(res, result, "Success");
});

marketplaceRouter.post("/orders/track", async (req, res) => {
  const result = await trackMarketplaceOrder(req);
  sendData(res, result, "Success");
});
