import { z } from "zod";

// Ids are PostgreSQL `integer` columns: a larger number would make the query
// fail with a 500 instead of answering 404.
const MAX_DATABASE_ID = 2_147_483_647;

export const databaseIdSchema = z
  .number()
  .int()
  .positive()
  .max(MAX_DATABASE_ID);

// Number() would read "1.5", "0x10", "1e3" or " 7" as numbers, so only plain
// decimal digits without a leading zero become an id.
export const idParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "Must be a positive whole number")
    .transform(Number)
    .pipe(databaseIdSchema),
});

export type IdParams = z.infer<typeof idParamsSchema>;
