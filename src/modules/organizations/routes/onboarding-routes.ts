import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { requireVendor } from "../../identity/lib/require-vendor.js";
import {
  getVendorOnboarding,
  reopenVendorOnboarding,
  saveVendorOnboardingStep,
  submitVendorOnboarding,
} from "../services/onboarding-service.js";

export const onboardingRouter = Router();

onboardingRouter.get("/", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await getVendorOnboarding(vendor.id);
  sendData(res, data, "Onboarding retrieved");
});

onboardingRouter.put("/", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await saveVendorOnboardingStep(vendor.id, req.body);
  sendData(res, data, "Onboarding step saved");
});

onboardingRouter.post("/submit", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await submitVendorOnboarding(vendor.id);
  sendData(res, data, "Submitted for review");
});

onboardingRouter.post("/reopen", async (req, res) => {
  const { vendor } = await requireVendor(req);
  const data = await reopenVendorOnboarding(vendor.id);
  sendData(res, data, "Onboarding reopened for edits");
});
