import type { CookieOptions } from "express";
import { env } from "../../common/config/env";

const isProduction = env.NODE_ENV === "production";

export const REFRESH_COOKIE_NAME = "refreshToken";

export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/auth",
};
