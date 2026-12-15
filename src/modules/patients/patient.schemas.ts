import { z } from "zod";

// Lengths match the varchar(100) columns of the patients table.
const nameSchema = z.string().trim().min(1).max(100);
const ageSchema = z.number().int().min(0).max(130);
const diagnosisSchema = z.string().trim().min(1).max(100);

export const createPatientSchema = z.object({
  name: nameSchema,
  age: ageSchema,
  diagnosis: diagnosisSchema.optional(),
});

export const updatePatientSchema = z
  .object({
    name: nameSchema.optional(),
    age: ageSchema.optional(),
    // null clears the diagnosis; leaving it out keeps the current one.
    diagnosis: diagnosisSchema.nullable().optional(),
  })
  .refine((fields) => Object.keys(fields).length > 0, {
    message: "At least one field is required",
  });
