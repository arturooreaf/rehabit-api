import { z } from "zod";
import { databaseIdSchema } from "../../common/id.schema";

const dateSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => !value.startsWith("0000-"), "Year must be 0001 or later");
const reasonSchema = z.string().trim().min(1).max(255);

export const createAppointmentSchema = z.object({
  patientId: databaseIdSchema,
  date: dateSchema,
  reason: reasonSchema.optional(),
});

export const updateAppointmentSchema = z
  .object({
    date: dateSchema.optional(),
    reason: reasonSchema.nullable().optional(),
  })
  .refine((fields) => Object.keys(fields).length > 0, {
    message: "At least one field is required",
  });
