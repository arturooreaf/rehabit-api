import pino from "pino";
import { requestContext } from "./context";
import { env } from "./config/env";

// Exported so a test can prove each path really hides its value.
export const logRedaction = {
  paths: [
    "password",
    "*.password",
    "*.*.password",
    "req.headers.authorization",
    "headers.authorization",
    "token",
    "*.token",
    "refreshToken",
    "*.refreshToken",
    "req.headers.cookie",
    "headers.cookie",
    'res.headers["set-cookie"]',
    'headers["set-cookie"]',
    "passwordHash",
    "*.passwordHash",
    "*.password_hash",
    "refreshTokenHash",
    "*.refreshTokenHash",
    "*.refresh_token_hash",
    // PostgreSQL puts the offending values in detail ("Key (email)=(...)
    // already exists"): the code and constraint are enough to debug.
    "err.detail",
  ],
  censor: "[REDACTED]",
};

export const logger = pino({
  // LOG_LEVEL lets the tests run silently (see test/setup-env.ts)
  level: env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug"),
  mixin() {
    const store = requestContext.getStore();
    return store ? { traceId: store.traceId } : {};
  },
  redact: logRedaction,
  ...(env.NODE_ENV === "development" && {
    transport: {
      target: "pino-pretty",
      options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" },
    },
  }),
});
