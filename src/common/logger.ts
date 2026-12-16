import pino from "pino";
import { requestContext } from "./context";
import { env } from "./config/env";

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
    "err.detail",
  ],
  censor: "[REDACTED]",
};

export const logger = pino({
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
