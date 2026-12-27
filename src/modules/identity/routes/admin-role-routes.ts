import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../lib/require-staff.js";
import {
  createRole,
  deleteRole,
  getRole,
  listPermissionCatalog,
  listRoles,
  updateRole,
} from "../services/role-admin-service.js";

export const adminRoleRouter = Router();
export const adminPermissionRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

adminPermissionRouter.get("/", async (req, res) => {
  await requirePermission(req, "roles.read");
  sendData(res, listPermissionCatalog(), "Permissions retrieved");
});

adminRoleRouter.get("/", async (req, res) => {
  await requirePermission(req, "roles.read");
  const pagination = parsePagination(req.query);
  const q = typeof req.query.q === "string" ? req.query.q : undefined;
  const data = await listRoles(pagination, q);
  sendData(res, data, "Roles retrieved");
});

adminRoleRouter.post("/", async (req, res) => {
  await requirePermission(req, "roles.manage");
  const data = await createRole(req.body);
  sendData(res, data, "Role created successfully", 201);
});

adminRoleRouter.get("/:roleId", async (req, res) => {
  await requirePermission(req, "roles.read");
  const data = await getRole(idParam(req.params.roleId));
  sendData(res, data, "Role retrieved");
});

adminRoleRouter.patch("/:roleId", async (req, res) => {
  await requirePermission(req, "roles.manage");
  const data = await updateRole(idParam(req.params.roleId), req.body);
  sendData(res, data, "Role updated");
});

adminRoleRouter.delete("/:roleId", async (req, res) => {
  await requirePermission(req, "roles.manage");
  const data = await deleteRole(idParam(req.params.roleId));
  sendData(res, data, "Role deleted");
});
