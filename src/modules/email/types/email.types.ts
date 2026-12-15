import type { z } from "zod";
import type { sendEmailSchema } from "../email.schemas";

export type SendEmailInput = z.infer<typeof sendEmailSchema>;

export interface SendEmailResult {
  id: string;
}
