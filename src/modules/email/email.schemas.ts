import { z } from "zod";

export const sendEmailSchema = z.object({
  to: z.string().trim().pipe(z.email().max(254)),
  subject: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(10_000),
});
