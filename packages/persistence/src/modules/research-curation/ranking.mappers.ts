import type { z } from "zod";
import type { RankingBatch } from "@baymax/contracts/research-curation";
import type { batchRow, decisionRow, runRow } from "./ranking.validators.ts";
export function toBatch(
  row: z.infer<typeof batchRow>,
  decisions: z.infer<typeof decisionRow>[],
): RankingBatch {
  return {
    ...row.definition,
    decisions: decisions.map((decision) => decision.definition),
  };
}
export function toRun(row: z.infer<typeof runRow>) {
  return row.definition;
}
