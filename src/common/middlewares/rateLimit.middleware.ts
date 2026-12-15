import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { ErrorBody } from "../http/errors";

const tooManyAttempts = {
  code: "too_many_requests",
  message: "Too many attempts. Please try again in 15 minutes.",
} satisfies ErrorBody;

// Passwords get guessed here, so it gets a much tighter budget than the rest
// of the API. The key is IP + email: physios behind the same clinic router
// share an IP and must not lock each other out, while generalLimiter still
// caps how many emails one IP can try.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: tooManyAttempts,
  standardHeaders: true,
  legacyHeaders: false,
  // A physio who signs in correctly several times must never be locked out.
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}|${loginEmail(req)}`,
});

// Every registration counts, successful or not: each one creates an account
// and hashes a password, so a script that succeeds is the one to stop.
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

// The limiter runs before validation, so the body can be anything. It is
// normalised like loginSchema does, or "LAURA@" and "laura@" would get two
// budgets for the same account.
function loginEmail(req: Request): string {
  const body: unknown = req.body;
  if (typeof body !== "object" || body === null || !("email" in body)) {
    return "";
  }
  return typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
}
