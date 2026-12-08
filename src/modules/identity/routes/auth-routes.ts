import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  clearSessionCookie,
  createBrowserSession,
  destroyBrowserSession,
  readSessionToken,
  setSessionCookie,
} from "../lib/session-cookie.js";
import {
  acceptCorporateInvite,
  dismissCorporateWelcome,
  getCorporateInvitePreview,
  getCurrentSession,
  login,
  registerCorporate,
  registerIndividual,
  registerVendor,
} from "../services/auth-service.js";

export const authRouter = Router();

authRouter.post("/register/individual", async (req, res) => {
  const result = await registerIndividual(req.body);
  const token = await createBrowserSession(result.user.id);
  setSessionCookie(res, token);
  sendData(res, result, "Account created successfully", 201);
});

authRouter.post("/register/vendor", async (req, res) => {
  const result = await registerVendor(req.body);
  const token = await createBrowserSession(result.user.id);
  setSessionCookie(res, token);
  sendData(res, result, "Account created successfully", 201);
});

authRouter.post("/register/corporate", async (req, res) => {
  const result = await registerCorporate(req.body);
  const token = await createBrowserSession(result.user.id);
  setSessionCookie(res, token);
  sendData(res, result, "Account created successfully", 201);
});

authRouter.post("/login", async (req, res) => {
  const result = await login(req.body);
  const token = await createBrowserSession(result.user.id);
  setSessionCookie(res, token);
  sendData(res, result, "Login successful");
});

authRouter.get("/corporate/invite", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const preview = await getCorporateInvitePreview(token);
  sendData(res, preview, "Success");
});

authRouter.post("/corporate/accept-invite", async (req, res) => {
  const result = await acceptCorporateInvite(req.body);
  const sessionToken = await createBrowserSession(result.user.id);
  setSessionCookie(res, sessionToken);
  sendData(res, result, "Invite accepted");
});

authRouter.get("/me", async (req, res) => {
  const result = await getCurrentSession(req);
  sendData(res, result, "Success");
});

authRouter.post("/corporate/welcome/dismiss", async (req, res) => {
  const result = await dismissCorporateWelcome(req);
  sendData(res, result, "Welcome dismissed");
});

authRouter.post("/logout", async (req, res) => {
  await destroyBrowserSession(readSessionToken(req));
  clearSessionCookie(res);
  sendData(res, null, "You have been logged out");
});
