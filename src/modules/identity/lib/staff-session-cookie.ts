import type { Request, Response } from "express";
import { StaffSessionModel } from "../models/staff-session.js";
import {
  clearNamedCookie,
  createSessionToken,
  hashToken,
  readNamedCookie,
  sessionCookieOptions,
} from "./cookie-token.js";

export const STAFF_SESSION_COOKIE = "og_staff_session";
/** Shorter than marketplace sessions — staff access is higher privilege. */
const STAFF_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function readStaffSessionToken(req: Request) {
  return readNamedCookie(req, STAFF_SESSION_COOKIE);
}

export async function createStaffBrowserSession(staffId: string) {
  const token = createSessionToken();
  await StaffSessionModel.create({
    tokenHash: hashToken(token),
    staffId,
    expiresAt: new Date(Date.now() + STAFF_SESSION_TTL_MS),
  });
  return token;
}

export function setStaffSessionCookie(res: Response, token: string) {
  res.cookie(
    STAFF_SESSION_COOKIE,
    token,
    sessionCookieOptions(STAFF_SESSION_TTL_MS),
  );
}

export function clearStaffSessionCookie(res: Response) {
  clearNamedCookie(res, STAFF_SESSION_COOKIE);
}

export async function destroyStaffBrowserSession(token: string | undefined) {
  if (!token) return;
  await StaffSessionModel.deleteOne({ tokenHash: hashToken(token) });
}

export async function findActiveStaffSession(token: string | undefined) {
  if (!token) return null;
  return StaffSessionModel.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
}
