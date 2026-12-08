import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  createCorporateMemberInvite,
  deleteCorporateMemberInvite,
  disableCorporateMember,
  getCorporateMember,
  listCorporateMembers,
  reactivateCorporateMember,
  resendCorporateMemberInvite,
  updateCorporateMember,
} from "../services/corporate-members-service.js";

export const corporateMembersRouter = Router();

corporateMembersRouter.get("/", async (req, res) => {
  const members = await listCorporateMembers(req);
  sendData(res, members, "Success");
});

corporateMembersRouter.get("/:memberId", async (req, res) => {
  const member = await getCorporateMember(req, req.params.memberId);
  sendData(res, member, "Success");
});

corporateMembersRouter.post("/invites", async (req, res) => {
  const result = await createCorporateMemberInvite(req, req.body, {
    sendEmail: true,
  });
  const message = result.emailSent
    ? "Invite sent"
    : result.emailError
      ? "Invite added, but the email failed. Use Resend invite."
      : "Invite added";
  sendData(res, result.member, message, 201);
});

corporateMembersRouter.post("/invites/:memberId/resend", async (req, res) => {
  const member = await resendCorporateMemberInvite(req, req.params.memberId);
  sendData(res, member, "Invite resent");
});

corporateMembersRouter.delete("/invites/:memberId", async (req, res) => {
  const result = await deleteCorporateMemberInvite(req, req.params.memberId);
  sendData(res, result, "Invite removed");
});

corporateMembersRouter.patch("/:memberId", async (req, res) => {
  const member = await updateCorporateMember(
    req,
    req.params.memberId,
    req.body,
  );
  sendData(res, member, "Member updated");
});

corporateMembersRouter.post("/:memberId/disable", async (req, res) => {
  const member = await disableCorporateMember(req, req.params.memberId);
  sendData(res, member, "Access disabled");
});

corporateMembersRouter.post("/:memberId/reactivate", async (req, res) => {
  const member = await reactivateCorporateMember(req, req.params.memberId);
  sendData(res, member, "Access restored");
});
