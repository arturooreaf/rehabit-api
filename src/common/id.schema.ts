import { z } from "zod";

const MAX_DATABASE_ID = 2_147_483_647;

export const databaseIdSchema = z
  .number()
  .int()
  .positive()
  .max(MAX_DATABASE_ID);

export const idParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "Must be a positive whole number")
    .transform(Number)
    .pipe(databaseIdSchema),
});

export type IdParams = z.infer<typeof idParamsSchema>;
