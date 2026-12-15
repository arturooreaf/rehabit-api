import type { Request, Response } from "express";
import * as authService from "./auth.service";
import { logger } from "../../common/logger";
import { REFRESH_COOKIE_NAME, refreshCookieOptions } from "./refresh-cookie";
import type { LoginInput, RegisterUserInput } from "./types/user.types";

export async function register(
  req: Request<unknown, unknown, RegisterUserInput>,
  res: Response,
) {
  try {
    const newUser = await authService.register(req.body);
    if (!newUser) {
      return res.status(409).json({ error: "Email is already registered" });
    }
    res.status(201).json(newUser);
  } catch (error) {
    logger.error({ err: error }, "Error registering user");
    res.status(500).json({ error: "Error registering user" });
  }
}
export async function login(
  req: Request<unknown, unknown, LoginInput>,
  res: Response,
) {
  try {
    const result = await authService.login(req.body);
    if (!result) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
    res.status(200).json({ token: result.token, user: result.user });
  } catch (error) {
    logger.error({ err: error }, "Error logging in");
    res.status(500).json({ error: "Error logging in" });
  }
}

export async function refresh(req: Request, res: Response) {
  const result = await authService.refresh(req.cookies[REFRESH_COOKIE_NAME]);
  if (result.outcome === "invalid") {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
    return res.status(401).json({ error: "Session expired" });
  }
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
  res.status(200).json({ token: result.token });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.cookies[REFRESH_COOKIE_NAME]);
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
  res.status(204).end();
}
