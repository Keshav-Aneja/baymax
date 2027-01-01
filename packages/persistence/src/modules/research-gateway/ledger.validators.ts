import { z } from "zod";
import { ToolExecution } from "@baymax/contracts/knowledge-opportunities";
export const quotaRow = z.object({
  daily: z.coerce.number().int().nonnegative(),
  monthly: z.coerce.number().int().nonnegative(),
  latest: z.coerce.date().nullable(),
});
export const executionRows = z
  .array(z.object({ definition: ToolExecution }))
  .transform((rows) => rows.map((row) => row.definition));
