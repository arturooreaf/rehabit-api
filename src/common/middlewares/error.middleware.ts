import type { Request, Response, NextFunction } from "express";
import { logger } from "../logger";
import { sendError } from "../http/errors";

function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(err);
    return;
  }

  const bodyParserType = errorType(err);
  if (bodyParserType === "entity.parse.failed") {
    sendError(res, 400, "invalid_json", "The request body is not valid JSON");
    return;
  }
  if (bodyParserType === "entity.too.large") {
    sendError(res, 413, "payload_too_large", "The request body is too large");
    return;
  }

  logger.error({ err }, "Unhandled error");
  sendError(res, 500, "internal_error", "Internal server error");
}

function errorType(err: unknown): unknown {
  return typeof err === "object" && err !== null && "type" in err
    ? err.type
    : undefined;
}

export default errorHandler;
