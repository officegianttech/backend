import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { env } from "../../../shared/config/env.js";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function readNamedCookie(req: Request, cookieName: string) {
  const header = req.headers.cookie;
  if (!header) return;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = decodeURIComponent(part.slice(0, separator).trim());
    if (name !== cookieName) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }
}

export function sessionCookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeMs,
  };
}

export function clearNamedCookie(res: Response, cookieName: string) {
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
