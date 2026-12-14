import * as AppointmentData from "./infra/repositories/appointment.repository";
import { logger } from "../../common/logger";
import {
  Appointment,
  UpdateAppointment,
  CreateAppointment,
} from "./types/appointment.types";

export async function listAppointments(
  ownerId: number,
): Promise<Appointment[]> {
  const appointments = await AppointmentData.getAll(ownerId);
  logger.debug({ ownerId, count: appointments.length }, "Appointments listed");
  return appointments;
}

export async function getAppointmentById(
  id: number,
  ownerId: number,
): Promise<Appointment | undefined> {
  const appointment = await AppointmentData.getById(id, ownerId);
  if (!appointment) {
    logger.debug({ appointmentId: id, ownerId }, "Appointment not found");
    return undefined;
  }
  logger.debug({ appointmentId: id }, "Appointment retrieved");
  return appointment;
}

export async function createAppointment(
  data: CreateAppointment,
  ownerId: number,
): Promise<Appointment | undefined> {
  const appointment = await AppointmentData.create(data, ownerId);
  if (!appointment) {
    logger.warn(
      { patientId: data.patient_id, ownerId },
      "Create failed: patient not found for this owner",
    );
    return undefined;
  }
  logger.info(
    { appointmentId: appointment.id, patientId: appointment.patient_id },
    "Appointment created",
  );
  return appointment;
}

export async function updateAppointment(
  id: number,
  ownerId: number,
  data: UpdateAppointment,
): Promise<Appointment | undefined> {
  const appointment = await AppointmentData.update(id, ownerId, data);
  if (!appointment) {
    logger.warn(
      { appointmentId: id, ownerId },
      "Update failed: appointment not found for this owner",
    );
    return undefined;
  }
  logger.info(
    { appointmentId: id, fields: Object.keys(data) },
    "Appointment updated",
  );
  return appointment;
}

export async function deleteAppointment(
  id: number,
  ownerId: number,
): Promise<boolean> {
  const deleted = await AppointmentData.remove(id, ownerId);
  if (!deleted) {
    logger.warn(
      { appointmentId: id, ownerId },
      "Delete failed: appointment not found for this owner",
    );
    return false;
  }
  logger.info({ appointmentId: id }, "Appointment deleted");
  return true;
}
