import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { sendError } from "../http/errors";

// The refresh cookie is sent with SameSite=None in production, so any site
// could make the browser POST it. CORS only hides the answer; the request
// still runs. Browsers always send Origin on a cross-site POST, so a foreign
// one is refused here. Without Origin it is not a browser on another site
// (curl, a server), and the cookie is the only credential that matters.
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
