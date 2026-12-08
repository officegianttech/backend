import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import { upsertPrimaryBranch } from "../services/corporate-branches-service.js";
import {
  completeCorporateOnboarding,
  createCorporateInvite,
  deleteCorporateInvite,
  getCorporateOnboardingState,
  getCorporateProfile,
  listCorporateInvites,
  updateCorporateProfile,
} from "../services/corporate-onboarding-service.js";

export const corporateOnboardingRouter = Router();

corporateOnboardingRouter.get("/onboarding", async (req, res) => {
  const state = await getCorporateOnboardingState(req);
  sendData(res, state, "Success");
});

corporateOnboardingRouter.post("/onboarding/complete", async (req, res) => {
  const result = await completeCorporateOnboarding(req);
  sendData(res, result, "Onboarding completed");
});

corporateOnboardingRouter.get("/profile", async (req, res) => {
  const profile = await getCorporateProfile(req);
  sendData(res, profile, "Success");
});

corporateOnboardingRouter.patch("/profile", async (req, res) => {
  const profile = await updateCorporateProfile(req, req.body);
  sendData(res, profile, "Company details saved");
});

/** Onboarding-only primary branch upsert. Post-onboarding CRUD lives under /corporate/branches. */
corporateOnboardingRouter.put("/branches/primary", async (req, res) => {
  const branch = await upsertPrimaryBranch(req, req.body);
  sendData(res, branch, "Branch saved");
});

corporateOnboardingRouter.get("/invites", async (req, res) => {
  const invites = await listCorporateInvites(req);
  sendData(res, invites, "Success");
});

corporateOnboardingRouter.post("/invites", async (req, res) => {
  const invite = await createCorporateInvite(req, req.body);
  sendData(res, invite, "Invite added", 201);
});

corporateOnboardingRouter.delete("/invites/:inviteId", async (req, res) => {
  const result = await deleteCorporateInvite(req, req.params.inviteId);
  sendData(res, result, "Invite removed");
});
