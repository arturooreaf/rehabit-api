import * as AppointmentData from "./infra/repositories/appointment.repository";
import { logger } from "../../common/logger";
import {
  Appointment,
  CreateAppointment,
  CreateAppointmentResult,
  DeleteAppointmentResult,
  GetAppointmentResult,
  UpdateAppointment,
  UpdateAppointmentResult,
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
): Promise<GetAppointmentResult> {
  const appointment = await AppointmentData.getById(id, ownerId);
  if (!appointment) {
    logger.debug({ appointmentId: id, ownerId }, "Appointment not found");
    return { outcome: "not_found" };
  }
  logger.debug({ appointmentId: id }, "Appointment retrieved");
  return { outcome: "found", appointment };
}

export async function createAppointment(
  data: CreateAppointment,
  ownerId: number,
): Promise<CreateAppointmentResult> {
  const appointment = await AppointmentData.create(data, ownerId);
  if (!appointment) {
    logger.warn(
      { patientId: data.patient_id, ownerId },
      "Create failed: patient not found for this owner",
    );
    return { outcome: "patient_not_found" };
  }
  logger.info(
    { appointmentId: appointment.id, patientId: appointment.patient_id },
    "Appointment created",
  );
  return { outcome: "created", appointment };
}

export async function updateAppointment(
  id: number,
  ownerId: number,
  data: UpdateAppointment,
): Promise<UpdateAppointmentResult> {
  const appointment = await AppointmentData.update(id, ownerId, data);
  if (!appointment) {
    logger.warn(
      { appointmentId: id, ownerId },
      "Update failed: appointment not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info(
    { appointmentId: id, fields: Object.keys(data) },
    "Appointment updated",
  );
  return { outcome: "updated", appointment };
}

export async function deleteAppointment(
  id: number,
  ownerId: number,
): Promise<DeleteAppointmentResult> {
  const deleted = await AppointmentData.remove(id, ownerId);
  if (!deleted) {
    logger.warn(
      { appointmentId: id, ownerId },
      "Delete failed: appointment not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info({ appointmentId: id }, "Appointment deleted");
  return { outcome: "deleted" };
}
