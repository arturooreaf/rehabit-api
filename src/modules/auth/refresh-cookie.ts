import type { CookieOptions } from "express";
import { IS_PRODUCTION } from "../../common/config/env";

export const REFRESH_COOKIE_NAME = "refreshToken";

export const REFRESH_TOKEN_TTL_DAYS = 7;

export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: IS_PRODUCTION ? "none" : "lax",
  path: "/auth",
  maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
};
