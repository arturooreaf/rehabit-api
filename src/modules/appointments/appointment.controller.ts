import type { Request, Response } from "express";
import * as appointmentService from "./appointment.service";
import { sendError } from "../../common/http/errors";
import type { IdParams } from "../../common/id.schema";
import type {
  CreateAppointment,
  UpdateAppointment,
} from "./types/appointment.types";

export async function getAppointments(req: Request, res: Response) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const appointments = await appointmentService.listAppointments(ownerId);
  res.status(200).json(appointments);
}

export async function getAppointmentById(
  req: Request<IdParams>,
  res: Response,
) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const result = await appointmentService.getAppointmentById(
    req.params.id,
    ownerId,
  );
  if (result.outcome === "not_found") {
    return sendError(
      res,
      404,
      "appointment_not_found",
      "Appointment not found",
    );
  }
  res.status(200).json(result.appointment);
}

export async function createAppointment(
  req: Request<unknown, unknown, CreateAppointment>,
  res: Response,
) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const result = await appointmentService.createAppointment(req.body, ownerId);
  // Another owner's patient answers the same 404 as a missing one.
  if (result.outcome === "patient_not_found") {
    return sendError(res, 404, "patient_not_found", "Patient not found");
  }
  res.status(201).json(result.appointment);
}

export async function updateAppointment(
  req: Request<IdParams, unknown, UpdateAppointment>,
  res: Response,
) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const result = await appointmentService.updateAppointment(
    req.params.id,
    ownerId,
    req.body,
  );
  if (result.outcome === "not_found") {
    return sendError(
      res,
      404,
      "appointment_not_found",
      "Appointment not found",
    );
  }
  res.status(200).json(result.appointment);
}

export async function deleteAppointment(req: Request<IdParams>, res: Response) {
  const ownerId = req.user?.userId;
  if (!ownerId) {
    return sendError(res, 401, "not_authenticated", "Not authenticated");
  }
  const result = await appointmentService.deleteAppointment(
    req.params.id,
    ownerId,
  );
  if (result.outcome === "not_found") {
    return sendError(
      res,
      404,
      "appointment_not_found",
      "Appointment not found",
    );
  }
  res.status(204).send();
}
