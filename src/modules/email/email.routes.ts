import { Router } from "express";
import * as emailController from "./email.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { validate } from "../../common/middlewares/validate.middleware";
import { sendEmailSchema } from "./email.schemas";

const router = Router();

router.use(authMiddleware);

router.post(
  "/",
  validate({ body: sendEmailSchema }),
  emailController.sendEmail,
); // POST /emails

export default router;
