import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { ErrorBody } from "../http/errors";

const tooManyAttempts = {
  code: "too_many_requests",
  message: "Too many attempts. Please try again in 15 minutes.",
} satisfies ErrorBody;

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: tooManyAttempts,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}|${loginEmail(req)}`,
});

export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: tooManyAttempts,
  standardHeaders: true,
  legacyHeaders: false,
});

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  message: {
    code: "too_many_requests",
    message: "Too many requests. Please try again later.",
  } satisfies ErrorBody,
  standardHeaders: true,
  legacyHeaders: false,
});

function loginEmail(req: Request): string {
  const body: unknown = req.body;
  if (typeof body !== "object" || body === null || !("email" in body)) {
    return "";
  }
  return typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
}
