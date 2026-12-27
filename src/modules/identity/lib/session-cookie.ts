import type { Request, Response } from "express";
import { SessionModel } from "../models/session.js";
import {
  clearNamedCookie,
  createSessionToken,
  hashToken,
  readNamedCookie,
  sessionCookieOptions,
} from "./cookie-token.js";

export const SESSION_COOKIE = "og_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function readSessionToken(req: Request) {
  return readNamedCookie(req, SESSION_COOKIE);
}

export async function createBrowserSession(userId: string) {
  const token = createSessionToken();
  await SessionModel.create({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(SESSION_TTL_MS));
}

export function clearSessionCookie(res: Response) {
  clearNamedCookie(res, SESSION_COOKIE);
}

export async function destroyBrowserSession(token: string | undefined) {
  if (!token) return;
  await SessionModel.deleteOne({ tokenHash: hashToken(token) });
}

export async function destroySessionsForUser(userId: string) {
  await SessionModel.deleteMany({ userId });
}

export async function findActiveSession(token: string | undefined) {
  if (!token) return null;
  return SessionModel.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
}
