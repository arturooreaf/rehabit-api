import type { NextFunction, Request, Response } from "express";

export function passThroughLimiters() {
  const pass = (_req: Request, _res: Response, next: NextFunction) => next();
  return { authLimiter: pass, generalLimiter: pass };
}

export function resendClientMock() {
  return { resendClient: { emails: { send: jest.fn() } } };
}
