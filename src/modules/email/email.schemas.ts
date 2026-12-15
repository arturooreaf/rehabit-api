import { z } from "zod";

export const sendEmailSchema = z.object({
  // 254 characters is the longest address SMTP can deliver to.
  to: z.string().trim().pipe(z.email().max(254)),
  subject: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(10_000),
});
