import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  createCorporateRole,
  deleteCorporateRole,
  getCorporatePermissionsCatalog,
  listCorporateRoles,
  updateCorporateRole,
} from "../services/corporate-role-service.js";

export const corporateRoleRouter = Router();
export const corporatePermissionRouter = Router();

corporateRoleRouter.get("/", async (req, res) => {
  const roles = await listCorporateRoles(req);
  sendData(res, roles, "Success");
});

corporateRoleRouter.post("/", async (req, res) => {
  const role = await createCorporateRole(req, req.body);
  sendData(res, role, "Role created", 201);
});

corporateRoleRouter.patch("/:roleId", async (req, res) => {
  const role = await updateCorporateRole(req, req.params.roleId, req.body);
  sendData(res, role, "Role updated");
});

corporateRoleRouter.delete("/:roleId", async (req, res) => {
  const result = await deleteCorporateRole(req, req.params.roleId);
  sendData(res, result, "Role deleted");
});

corporatePermissionRouter.get("/", async (req, res) => {
  const catalog = await getCorporatePermissionsCatalog(req);
  sendData(res, catalog, "Success");
});
