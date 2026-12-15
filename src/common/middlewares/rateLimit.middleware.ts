import rateLimit from "express-rate-limit";
import type { ErrorBody } from "../http/errors";

// Strict: only for login and register
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    code: "too_many_requests",
    message: "Too many attempts. Please try again in 15 minutes.",
  } satisfies ErrorBody,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Only failed attempts count
});

// General: for the rest of the API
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
