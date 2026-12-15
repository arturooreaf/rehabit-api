import rateLimit from "express-rate-limit";
import type { ErrorBody } from "../http/errors";

// Login and register are where passwords get guessed, so they get a much
// tighter budget than the rest of the API.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    code: "too_many_requests",
    message: "Too many attempts. Please try again in 15 minutes.",
  } satisfies ErrorBody,
  standardHeaders: true,
  legacyHeaders: false,
  // A physio who signs in correctly several times must never be locked out.
  skipSuccessfulRequests: true,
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
