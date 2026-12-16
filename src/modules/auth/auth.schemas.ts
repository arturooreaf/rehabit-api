import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(100));

export const registerSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Must be at most 72 bytes",
    ),
  name: z.string().trim().min(1).max(100),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});
