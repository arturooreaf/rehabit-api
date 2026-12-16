import * as appointmentRepository from "./infra/repositories/appointment.repository";
import { logger } from "../../common/logger";
import {
  Appointment,
  CreateAppointmentInput,
  CreateAppointmentResult,
  DeleteAppointmentResult,
  GetAppointmentResult,
  UpdateAppointmentInput,
  UpdateAppointmentResult,
} from "./types/appointment.types";

export async function listAppointments(
  ownerId: number,
): Promise<Appointment[]> {
  const appointments = await appointmentRepository.getAll(ownerId);
  logger.debug({ ownerId, count: appointments.length }, "Appointments listed");
  return appointments;
}

export async function getAppointmentById(
  id: number,
  ownerId: number,
): Promise<GetAppointmentResult> {
  const appointment = await appointmentRepository.getById(id, ownerId);
  if (!appointment) {
    logger.debug({ appointmentId: id, ownerId }, "Appointment not found");
    return { outcome: "not_found" };
  }
  logger.debug({ appointmentId: id }, "Appointment retrieved");
  return { outcome: "found", appointment };
}

export async function createAppointment(
  input: CreateAppointmentInput,
  ownerId: number,
): Promise<CreateAppointmentResult> {
  const appointment = await appointmentRepository.create(input, ownerId);
  if (!appointment) {
    logger.warn(
      { patientId: input.patientId, ownerId },
      "Create failed: patient not found for this owner",
    );
    return { outcome: "patient_not_found" };
  }
  logger.info(
    { appointmentId: appointment.id, patientId: appointment.patientId },
    "Appointment created",
  );
  return { outcome: "created", appointment };
}

export async function updateAppointment(
  id: number,
  ownerId: number,
  changes: UpdateAppointmentInput,
): Promise<UpdateAppointmentResult> {
  const appointment = await appointmentRepository.update(id, ownerId, changes);
  if (!appointment) {
    logger.warn(
      { appointmentId: id, ownerId },
      "Update failed: appointment not found for this owner",
    );
    return { outcome: "not_found" };
  }
  logger.info(
    { appointmentId: id, fields: Object.keys(changes) },
    "Appointment updated",
  );
  return { outcome: "updated", appointment };
}

export async function deleteAppointment(
  id: number,
  ownerId: number,
): Promise<DeleteAppointmentResult> {
  const deleted = await appointmentRepository.remove(id, ownerId);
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
