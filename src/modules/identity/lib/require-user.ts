import type { Request } from "express";
import { AppError } from "../../../shared/middleware/error-handler.js";
import { findActiveSession, readSessionToken } from "./session-cookie.js";
import { UserModel } from "../models/user.js";

export async function requireUser(req: Request) {
  const session = await findActiveSession(readSessionToken(req));
  if (!session) {
    throw new AppError("Not authenticated", 401);
  }

  const user = await UserModel.findById(session.userId);
  if (!user || user.status !== "active") {
    throw new AppError("Not authenticated", 401);
  }

  return { user };
}
