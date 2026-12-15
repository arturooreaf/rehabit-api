import type { Response } from "express";

// Clients branch on the code, never on the message, so a code is never
// renamed once it ships. docs/openapi.yaml lists the same values.
export type ErrorCode =
  | "invalid_input"
  | "invalid_json"
  | "payload_too_large"
  | "invalid_credentials"
  | "email_taken"
  | "not_authenticated"
  | "invalid_token"
  | "session_expired"
  | "origin_not_allowed"
  | "patient_not_found"
  | "appointment_not_found"
  | "email_not_sent"
  | "route_not_found"
  | "too_many_requests"
  | "internal_error";

export interface ErrorBody {
  code: ErrorCode;
  message: string;
}

export function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
): void {
  const body: ErrorBody = { code, message };
  res.status(status).json(body);
}
