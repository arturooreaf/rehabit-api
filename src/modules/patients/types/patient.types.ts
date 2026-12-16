import type { z } from "zod";
import type {
  createPatientSchema,
  updatePatientSchema,
} from "../patient.schemas";

export interface Patient {
  id: number;
  name: string;
  age: number;
  diagnosis: string | null;
  ownerId: number;
}

export type CreatePatientInput = z.infer<typeof createPatientSchema>;

export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;

export type GetPatientResult =
  { outcome: "found"; patient: Patient } | { outcome: "not_found" };

export type UpdatePatientResult =
  { outcome: "updated"; patient: Patient } | { outcome: "not_found" };

export type DeletePatientResult =
  { outcome: "deleted" } | { outcome: "not_found" };
