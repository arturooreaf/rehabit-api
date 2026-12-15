import { Router } from "express";
import * as authController from "./auth.controller";
import {
  loginLimiter,
  registerLimiter,
} from "../../common/middlewares/rateLimit.middleware";
import { requireAllowedOrigin } from "../../common/middlewares/origin.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { loginSchema, registerSchema } from "./auth.schemas";

const router = Router();
router.post(
  "/register",
  registerLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
router.post(
  "/login",
  loginLimiter,
  validate({ body: loginSchema }),
  authController.login,
);
// No limiter of its own: a refresh token carries a 256-bit random secret that
// cannot be guessed, a reused one revokes the whole session, and
// generalLimiter still caps each IP. A tight limit would only log out a
// physio with several tabs open.
router.post("/refresh", requireAllowedOrigin, authController.refresh);
router.post("/logout", requireAllowedOrigin, authController.logout);

export default router;
