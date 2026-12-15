import type { z } from "zod";
import type {
  createAppointmentSchema,
  updateAppointmentSchema,
} from "../appointment.schemas";

export interface Appointment {
  id: number;
  patient_id: number;
  date: Date;
  reason?: string;
}

export type CreateAppointment = z.infer<typeof createAppointmentSchema>;

export type UpdateAppointment = z.infer<typeof updateAppointmentSchema>;

export type GetAppointmentResult =
  { outcome: "found"; appointment: Appointment } | { outcome: "not_found" };

export type CreateAppointmentResult =
  | { outcome: "created"; appointment: Appointment }
  | { outcome: "patient_not_found" };

export type UpdateAppointmentResult =
  { outcome: "updated"; appointment: Appointment } | { outcome: "not_found" };

export type DeleteAppointmentResult =
  { outcome: "deleted" } | { outcome: "not_found" };
