import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env";
import { logger } from "../logger";
import { sendError } from "../http/errors";

export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : undefined;
  if (!token) {
    sendError(res, 401, "not_authenticated", "Token not provided");
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: number };
    req.user = payload;
    next();
  } catch (error) {
    logger.warn({ err: error }, "Invalid or expired token");
    sendError(res, 401, "invalid_token", "Invalid or expired token");
  }
}

// Controllers behind authMiddleware always have a user. Reaching this without
// one means a route forgot the middleware: a bug that must fail loudly as a
// 500, never be answered as if the caller were anonymous.
export function requireUserId(req: Pick<Request, "user">): number {
  if (!req.user) {
    throw new Error("requireUserId used on a route without authMiddleware");
  }
  return req.user.userId;
}
