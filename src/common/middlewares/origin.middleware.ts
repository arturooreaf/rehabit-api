import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { sendError } from "../http/errors";

export function requireAllowedOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const origin = req.headers.origin;
  if (origin !== undefined && !env.CORS_ORIGIN.includes(origin)) {
    sendError(res, 403, "origin_not_allowed", "Origin not allowed");
    return;
  }
  next();
}
