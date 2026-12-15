import type { Request, Response } from "express";
import { sendError } from "../http/errors";

// Without it, Express answers an unknown route with an HTML page, the only
// response of the API that would not follow the error body.
export function routeNotFound(_req: Request, res: Response) {
  sendError(res, 404, "route_not_found", "Route not found");
}
