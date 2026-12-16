import { resendClient } from "./resend.client";
import { RESEND_FROM } from "../config/env";
import { logger } from "../logger";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
};

export type SendEmailResult =
  { outcome: "sent"; id: string } | { outcome: "rejected" };

export async function sendEmail(
  message: EmailMessage,
): Promise<SendEmailResult> {
  const { data: sent, error } = await resendClient.emails.send({
    from: RESEND_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });

  if (error || !sent) {
    logger.error({ err: error }, "Resend rejected the email");
    return { outcome: "rejected" };
  }

  logger.info({ emailId: sent.id }, "Email sent");
  return { outcome: "sent", id: sent.id };
}
