import { z } from "zod";
import { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import { Id } from "@baymax/contracts/user-preference-engine/identity";

export const objectiveRow = z
  .object({
    intent_id: Id,
    plan_version: Id,
    profile_version: z.number().int().nonnegative(),
    definition: ObjectivePlan,
  })
  .superRefine((row, ctx) => {
    if (
      row.intent_id !== row.definition.intentId ||
      row.plan_version !== row.definition.planVersion ||
      row.profile_version !== row.definition.profileVersion
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Stored objective envelope mismatch",
      });
  });
