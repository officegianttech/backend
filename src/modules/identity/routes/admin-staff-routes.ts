import { Router } from "express";
import { parsePagination } from "../../../shared/http/pagination.js";
import { sendData } from "../../../shared/http/response.js";
import { requirePermission } from "../lib/require-staff.js";
import {
  cancelStaffInvite,
  inviteStaffMember,
  listStaffMembers,
  parseStaffListQuery,
  resendStaffInvite,
  updateStaffRole,
  updateStaffStatus,
} from "../services/staff-admin-service.js";

export const adminStaffRouter = Router();

function idParam(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

adminStaffRouter.get("/", async (req, res) => {
  await requirePermission(req, "staff.read");
  const pagination = parsePagination(req.query);
  const filters = parseStaffListQuery(req.query as Record<string, unknown>);
  const data = await listStaffMembers({ ...pagination, ...filters });
  sendData(res, data, "Members retrieved");
});

adminStaffRouter.post("/", async (req, res) => {
  const access = await requirePermission(req, "staff.manage");
  const result = await inviteStaffMember(req.body, {
    id: access.staff.id,
    firstName: access.staff.firstName,
    lastName: access.staff.lastName,
  });

  const message = result.emailSent
    ? "Invite sent successfully"
    : "Member added, but the invite email failed. Use Resend invite.";

  sendData(res, result, message, 201);
});

adminStaffRouter.post("/:staffId/resend-invite", async (req, res) => {
  const access = await requirePermission(req, "staff.manage");
  const data = await resendStaffInvite(idParam(req.params.staffId), {
    id: access.staff.id,
    firstName: access.staff.firstName,
    lastName: access.staff.lastName,
  });
  sendData(res, data, "Invite resent successfully");
});

adminStaffRouter.delete("/:staffId/invite", async (req, res) => {
  await requirePermission(req, "staff.manage");
  const data = await cancelStaffInvite(idParam(req.params.staffId));
  sendData(res, data, "Invite cancelled");
});

adminStaffRouter.patch("/:staffId/role", async (req, res) => {
  await requirePermission(req, "staff.manage");
  const data = await updateStaffRole(idParam(req.params.staffId), req.body);
  sendData(res, data, "Member role updated");
});

adminStaffRouter.patch("/:staffId/status", async (req, res) => {
  await requirePermission(req, "staff.manage");
  const data = await updateStaffStatus(idParam(req.params.staffId), req.body);
  sendData(
    res,
    data,
    data.status === "disabled"
      ? "Member access disabled"
      : "Member reactivated",
  );
});
