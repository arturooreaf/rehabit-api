import { Router } from "express";
import * as authController from "./auth.controller";
import { authLimiter } from "../../common/middlewares/rateLimit.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { loginSchema, registerSchema } from "./auth.schemas";

const router = Router();
router.post(
  "/register",
  authLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
router.post(
  "/login",
  authLimiter,
  validate({ body: loginSchema }),
  authController.login,
);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);

export default router;
