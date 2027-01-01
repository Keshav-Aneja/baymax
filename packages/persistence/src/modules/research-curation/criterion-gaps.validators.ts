import { z } from "zod";
import { SearchGroup } from "@baymax/contracts/knowledge-opportunities";
import { CriterionAction } from "@baymax/contracts/research-curation";
export const searchGroupRow = z
  .object({ group_id: z.string(), definition: SearchGroup })
  .refine((r) => r.group_id === r.definition.id, "Search group ID mismatch");
export const criterionActionRow = z
  .object({
    gap_id: z.string(),
    ordinal: z.number().int(),
    criterion_id: z.string(),
    action_key: z.string(),
    definition: CriterionAction,
  })
  .refine(
    (r) =>
      r.gap_id === r.definition.gapId &&
      r.ordinal === r.definition.ordinal &&
      r.criterion_id === r.definition.criterionId &&
      r.action_key === r.definition.actionKey,
    "Criterion action ID mismatch",
  );
