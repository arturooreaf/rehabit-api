import dotenv from "dotenv";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .optional(),
  // Express's own format: false trusts nobody, true trusts every proxy, a
  // number trusts that many hops. Trusting a proxy that is not there lets any
  // client pick its IP with X-Forwarded-For and dodge the rate limits.
  TRUST_PROXY: z
    .string()
    .regex(/^(true|false|\d+)$/, "Must be true, false or a number of proxies")
    .default("false")
    .transform((value): boolean | number => {
      if (value === "true") return true;
      if (value === "false") return false;
      return Number(value);
    }),
  // HS256 is only as strong as its key: below 32 characters it can be brute
  // forced offline from a single token.
  JWT_SECRET: z.string().min(32),
  DATABASE_URL: z.url(),
  CORS_ORIGIN: z
    .string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(z.url()).min(1)),
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

// Only names and rules go into the message, never a value: it is printed at
// startup and the values are secrets.
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const definedValues: Record<string, string> = {};
  for (const [name, value] of Object.entries(source)) {
    // A copied .env.example leaves "NAME=": empty means not set.
    if (value !== undefined && value !== "") {
      definedValues[name] = value;
    }
  }

  const parsed = envSchema.safeParse(definedValues);
  if (!parsed.success) {
    const problems: string[] = [];
    for (const issue of parsed.error.issues) {
      problems.push(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    throw new Error(`Invalid environment variables:\n${problems.join("\n")}`);
  }
  return parsed.data;
}

dotenv.config({
  path: process.env.NODE_ENV === "test" ? ".env.test" : ".env",
  quiet: true,
});

export const env = parseEnv(process.env);
