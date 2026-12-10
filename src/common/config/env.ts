import dotenv from "dotenv";
const envFile = process.env.NODE_ENV === "test" ? ".env.test" : ".env";

dotenv.config({ path: envFile, quiet: true });
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} is not defined`);
  }
  return value;
}
export const CORS_ORIGIN = requireEnv("CORS_ORIGIN");
export const JWT_SECRET = requireEnv("JWT_SECRET");
export const DATABASE_URL = requireEnv("DATABASE_URL");
export const RESEND_API_KEY = requireEnv("RESEND_API_KEY");
export const RESEND_FROM = requireEnv("RESEND_FROM");
export const IS_PRODUCTION = process.env.NODE_ENV === "production";
