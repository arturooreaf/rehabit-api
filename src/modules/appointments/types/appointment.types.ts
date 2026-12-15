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
