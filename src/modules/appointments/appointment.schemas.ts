import { z } from "zod";
import { databaseIdSchema } from "../../common/id.schema";

// ISO 8601 with seconds and a zone (Z or +hh:mm). PostgreSQL has no year 0,
// so that one is refused here instead of failing in the INSERT.
const dateSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => !value.startsWith("0000-"), "Year must be 0001 or later");
// Matches the varchar(255) column of the appointments table.
const reasonSchema = z.string().trim().min(1).max(255);

export const createAppointmentSchema = z.object({
  patientId: databaseIdSchema,
  date: dateSchema,
  reason: reasonSchema.optional(),
});

export const updateAppointmentSchema = z
  .object({
    date: dateSchema.optional(),
    // null clears the reason; leaving it out keeps the current one.
    reason: reasonSchema.nullable().optional(),
  })
  .refine((fields) => Object.keys(fields).length > 0, {
    message: "At least one field is required",
  });
