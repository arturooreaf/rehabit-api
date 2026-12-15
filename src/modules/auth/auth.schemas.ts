import { z } from "zod";

// One address is one account: emails are compared and stored lowercased.
// 100 matches the varchar(100) column of the users table.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(100));

export const registerSchema = z.object({
  email: emailSchema,
  // bcrypt silently ignores everything after the first 72 bytes, so a longer
  // password would not protect more than its beginning.
  password: z
    .string()
    .min(8)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Must be at most 72 bytes",
    ),
  name: z.string().trim().min(1).max(100),
});

// No length rules here: login only compares, and a rule added later must not
// lock out the accounts created before it.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});
