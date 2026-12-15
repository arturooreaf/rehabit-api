import { resendClient } from "./infra/resend.client";
import { RESEND_FROM } from "../../common/config/env";
import { logger } from "../../common/logger";
import { SendEmailInput, SendEmailResult } from "./types/email.types";

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const { data: sent, error } = await resendClient.emails.send({
    from: RESEND_FROM,
    to: input.to,
    subject: input.subject,
    text: input.text,
  });

  if (error || !sent) {
    logger.error({ err: error }, "Resend rejected the email");
    return { outcome: "rejected" };
  }

  logger.info({ emailId: sent.id }, "Email sent");
  return { outcome: "sent", id: sent.id };
}
