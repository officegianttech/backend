import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { requireVendor } from "../../identity/lib/require-vendor.js";
import {
  createVendorProduct,
  getVendorProduct,
  listVendorProducts,
  setVendorProductStatus,
  setVendorProductStock,
  submitVendorProductForReview,
  updateVendorProduct,
} from "../services/product-service.js";

export const productRouter = Router();

productRouter.get("/", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await listVendorProducts(vendor.id);
  sendData(res, data, "Products retrieved");
});

productRouter.post("/", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await createVendorProduct(vendor.id, req.body);
  sendData(res, data, "Product created", 201);
});

function productIdParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

productRouter.get("/:productId", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await getVendorProduct(
    vendor.id,
    productIdParam(req.params.productId),
  );
  sendData(res, data, "Product retrieved");
});

productRouter.put("/:productId", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await updateVendorProduct(
    vendor.id,
    productIdParam(req.params.productId),
    req.body,
  );
  sendData(res, data, "Product updated");
});

productRouter.patch("/:productId/status", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await setVendorProductStatus(
    vendor.id,
    productIdParam(req.params.productId),
    req.body,
  );
  sendData(res, data, "Product status updated");
});

productRouter.patch("/:productId/stock", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await setVendorProductStock(
    vendor.id,
    productIdParam(req.params.productId),
    req.body,
  );
  sendData(res, data, "Product stock updated");
});

productRouter.post("/:productId/submit", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await submitVendorProductForReview(
    vendor.id,
    productIdParam(req.params.productId),
  );
  sendData(res, data, "Product submitted for review");
});
