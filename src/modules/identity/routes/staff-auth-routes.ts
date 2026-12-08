import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  clearStaffSessionCookie,
  createStaffBrowserSession,
  destroyStaffBrowserSession,
  readStaffSessionToken,
  setStaffSessionCookie,
} from "../lib/staff-session-cookie.js";
import {
  acceptStaffInvite,
  getCurrentStaffSession,
  loginStaff,
} from "../services/staff-auth-service.js";

export const staffAuthRouter = Router();

staffAuthRouter.post("/login", async (req, res) => {
  const result = await loginStaff(req.body);
  const token = await createStaffBrowserSession(result.staff.id);
  setStaffSessionCookie(res, token);
  sendData(res, result, "Login successful");
});

staffAuthRouter.post("/accept-invite", async (req, res) => {
  const result = await acceptStaffInvite(req.body);
  const token = await createStaffBrowserSession(result.staff.id);
  setStaffSessionCookie(res, token);
  sendData(res, result, "Account activated successfully");
});

staffAuthRouter.get("/me", async (req, res) => {
  const result = await getCurrentStaffSession(req);
  sendData(res, result, "Success");
});

staffAuthRouter.post("/logout", async (req, res) => {
  await destroyStaffBrowserSession(readStaffSessionToken(req));
  clearStaffSessionCookie(res);
  sendData(res, null, "You have been logged out");
});
