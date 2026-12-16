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
router.post("/refresh", requireAllowedOrigin, authController.refresh);
router.post("/logout", requireAllowedOrigin, authController.logout);

export default router;
