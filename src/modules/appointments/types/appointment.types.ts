import type { z } from "zod";
import type {
  createAppointmentSchema,
  updateAppointmentSchema,
} from "../appointment.schemas";

export interface Appointment {
  id: number;
  patientId: number;
  date: Date;
  reason: string | null;
}

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;

export type GetAppointmentResult =
  { outcome: "found"; appointment: Appointment } | { outcome: "not_found" };

export type CreateAppointmentResult =
  | { outcome: "created"; appointment: Appointment }
  | { outcome: "patient_not_found" };

export type UpdateAppointmentResult =
  { outcome: "updated"; appointment: Appointment } | { outcome: "not_found" };

export type DeleteAppointmentResult =
  { outcome: "deleted" } | { outcome: "not_found" };
