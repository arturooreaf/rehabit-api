import pino from "pino";
import { requestContext } from "./context";
import { env } from "./config/env";

export const logger = pino({
  // LOG_LEVEL lets the tests run silently (see test/setup-env.ts)
  level: env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug"),
  mixin() {
    const store = requestContext.getStore();
    return store ? { traceId: store.traceId } : {};
  },
  redact: {
    paths: [
      "password",
      "*.password",
      "req.headers.authorization",
      "headers.authorization",
      "token",
      "*.token",
      "refreshToken",
      "*.refreshToken",
      "req.headers.cookie",
      "headers.cookie",
    ],
    censor: "[REDACTED]",
  },
  ...(env.NODE_ENV === "development" && {
    transport: {
      target: "pino-pretty",
      options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" },
    },
  }),
});
