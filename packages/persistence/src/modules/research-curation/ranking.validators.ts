import { z } from "zod";
import {
  RankingBatch,
  RankingDecision,
  ResearchRun,
} from "@baymax/contracts/research-curation";
export const batchRow = z.object({
  definition: RankingBatch.omit({ decisions: true }),
});
export const decisionRow = z.object({ definition: RankingDecision });
export const runRow = z.object({ definition: ResearchRun });
export const opportunityIdRow = z.object({ opportunity_id: z.string() });
