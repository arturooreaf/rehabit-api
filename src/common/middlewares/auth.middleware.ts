import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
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

  // Pinning the algorithm stops a token from choosing how it is checked
  // ("none", or another family). The payload is checked too: a valid
  // signature only proves who signed it, not that it has the expected shape.
  const accessTokenPayloadSchema = z.object({
    userId: z.number().int().positive(),
    sessionId: z.uuid().exactOptional(),
  });
  let payload: unknown;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch (error) {
    logger.warn({ err: error }, "Invalid or expired token");
    sendError(res, 401, "invalid_token", "Invalid or expired token");
    return;
  }

  const parsed = accessTokenPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    logger.warn("Token payload has an unexpected shape");
    sendError(res, 401, "invalid_token", "Invalid or expired token");
    return;
  }
  req.user = parsed.data;
  next();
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
