import type { Request, Response } from "express";
import { sendError } from "../http/errors";

export function routeNotFound(_req: Request, res: Response) {
  sendError(res, 404, "route_not_found", "Route not found");
}
