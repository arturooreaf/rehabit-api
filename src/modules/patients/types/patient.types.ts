import type { z } from "zod";
import type {
  createPatientSchema,
  updatePatientSchema,
} from "../patient.schemas";

export interface Patient {
  id: number;
  name: string;
  age: number;
  diagnosis?: string;
  owner_id: number;
}

export type CreatePatientInput = z.infer<typeof createPatientSchema>;

export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
