import type { Request, Response } from "express";
import * as emailService from "./email.service";
import { sendError } from "../../common/http/errors";
import type { SendEmailInput } from "./types/email.types";

export async function sendEmail(
  req: Request<unknown, unknown, SendEmailInput>,
  res: Response,
) {
  const result = await emailService.sendEmail(req.body);
  if (result.outcome === "rejected") {
    return sendError(res, 502, "email_not_sent", "Could not send email");
  }
  res.status(202).json({ id: result.id });
}
