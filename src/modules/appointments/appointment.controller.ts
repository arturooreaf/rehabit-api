import type { Request, Response } from "express";
import * as appointmentService from "./appointment.service";
import { logger } from "../../common/logger";
import type { IdParams } from "../../common/id.schema";
import type {
  CreateAppointment,
  UpdateAppointment,
} from "./types/appointment.types";

export async function getAppointments(req: Request, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const appointments = await appointmentService.listAppointments(ownerId);
    res.status(200).json(appointments);
  } catch (error) {
    logger.error({ err: error }, "Error getting appointments");
    res.status(500).json({ error: "Error getting appointments" });
  }
}

export async function getAppointmentById(
  req: Request<IdParams>,
  res: Response,
) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const appointment = await appointmentService.getAppointmentById(
      req.params.id,
      ownerId,
    );
    if (!appointment) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    res.status(200).json(appointment);
  } catch (error) {
    logger.error({ err: error }, "Error getting appointment");
    res.status(500).json({ error: "Error getting appointment" });
  }
}

export async function createAppointment(
  req: Request<unknown, unknown, CreateAppointment>,
  res: Response,
) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const newAppointment = await appointmentService.createAppointment(
      req.body,
      ownerId,
    );
    // Another owner's patient answers the same 404 as a missing one.
    if (!newAppointment) {
      return res.status(404).json({ error: "Patient not found" });
    }
    res.status(201).json(newAppointment);
  } catch (error) {
    logger.error({ err: error }, "Error creating appointment");
    res.status(500).json({ error: "Error creating appointment" });
  }
}

export async function updateAppointment(
  req: Request<IdParams, unknown, UpdateAppointment>,
  res: Response,
) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const updated = await appointmentService.updateAppointment(
      req.params.id,
      ownerId,
      req.body,
    );
    if (!updated) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    res.status(200).json(updated);
  } catch (error) {
    logger.error({ err: error }, "Error updating appointment");
    res.status(500).json({ error: "Error updating appointment" });
  }
}

export async function deleteAppointment(req: Request<IdParams>, res: Response) {
  try {
    const ownerId = req.user?.userId;
    if (!ownerId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const deleted = await appointmentService.deleteAppointment(
      req.params.id,
      ownerId,
    );
    if (!deleted) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    res.status(204).send();
  } catch (error) {
    logger.error({ err: error }, "Error deleting appointment");
    res.status(500).json({ error: "Error deleting appointment" });
  }
}
