import type { Request, Response } from "express";
import * as authService from "./auth.service";
import { sendError } from "../../common/http/errors";
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from "./refresh-cookie";
import type { LoginInput, RegisterUserInput } from "./types/user.types";

export async function register(
  req: Request<unknown, unknown, RegisterUserInput>,
  res: Response,
) {
  const result = await authService.register(req.body);
  if (result.outcome === "email_taken") {
    return sendError(res, 409, "email_taken", "Email is already registered");
  }
  res.status(201).json(result.user);
}

export async function login(
  req: Request<unknown, unknown, LoginInput>,
  res: Response,
) {
  const result = await authService.login(req.body);
  if (result.outcome === "invalid_credentials") {
    return sendError(res, 401, "invalid_credentials", "Invalid credentials");
  }
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
    ...refreshCookieOptions,
    expires: result.sessionExpiresAt,
  });
  res.status(200).json({ token: result.token, user: result.user });
}

export async function refresh(req: Request, res: Response) {
  const result = await authService.refresh(req.cookies[REFRESH_COOKIE_NAME]);
  if (result.outcome === "invalid") {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
    return sendError(res, 401, "session_expired", "Session expired");
  }
  if (result.outcome === "refreshed_within_grace") {
    return res.status(200).json({ token: result.token });
  }
  // The session's absolute expiry, not a fresh 7 days: refreshing must not
  // keep the cookie alive past the session the server will still accept.
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
    ...refreshCookieOptions,
    expires: result.sessionExpiresAt,
  });
  res.status(200).json({ token: result.token });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.cookies[REFRESH_COOKIE_NAME]);
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
  res.status(204).end();
}
