import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  createCorporateBranch,
  deactivateCorporateBranch,
  getCorporateBranch,
  listCorporateBranches,
  reactivateCorporateBranch,
  setCorporateBranchPrimary,
  updateCorporateBranch,
} from "../services/corporate-branches-service.js";

export const corporateBranchesRouter = Router();

corporateBranchesRouter.get("/", async (req, res) => {
  const branches = await listCorporateBranches(req);
  sendData(res, branches, "Success");
});

corporateBranchesRouter.get("/:branchId", async (req, res) => {
  const branch = await getCorporateBranch(req, req.params.branchId);
  sendData(res, branch, "Success");
});

corporateBranchesRouter.post("/", async (req, res) => {
  const branch = await createCorporateBranch(req, req.body);
  sendData(res, branch, "Branch added", 201);
});

corporateBranchesRouter.patch("/:branchId", async (req, res) => {
  const branch = await updateCorporateBranch(
    req,
    req.params.branchId,
    req.body,
  );
  sendData(res, branch, "Branch updated");
});

corporateBranchesRouter.post("/:branchId/set-primary", async (req, res) => {
  const branch = await setCorporateBranchPrimary(req, req.params.branchId);
  sendData(res, branch, "Primary branch updated");
});

corporateBranchesRouter.post("/:branchId/deactivate", async (req, res) => {
  const branch = await deactivateCorporateBranch(req, req.params.branchId);
  sendData(res, branch, "Branch deactivated");
});

corporateBranchesRouter.post("/:branchId/reactivate", async (req, res) => {
  const branch = await reactivateCorporateBranch(req, req.params.branchId);
  sendData(res, branch, "Branch reactivated");
});
