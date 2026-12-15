import type { Request, Response } from "express";
import * as emailService from "./email.service";
import { logger } from "../../common/logger";
import type { SendEmailInput } from "./types/email.types";

export async function sendEmail(
  req: Request<unknown, unknown, SendEmailInput>,
  res: Response,
) {
  try {
    const result = await emailService.sendEmail(req.body);

    if (!result) {
      return res.status(502).json({ error: "Could not send email" });
    }

    res.status(202).json(result);
  } catch (error) {
    logger.error({ err: error }, "Error sending email");
    res.status(500).json({ error: "Error sending email" });
  }
}
