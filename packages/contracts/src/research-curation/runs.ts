import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { KnowledgeOpportunity } from "../knowledge-opportunities/opportunities";
import { ResearchBudget, ResearchDepth, RankingBatch } from "./ranking";

export const ResearchStatus = z.enum([
  "pending",
  "planning",
  "retrieving",
  "analyzing",
  "verifying",
  "synthesizing",
  "checking_gaps",
  "curating",
  "validating",
  "completed",
  "deferred",
  "budget_exhausted",
  "blocked",
  "failed",
  "cancelled",
]);
export type ResearchStatus = z.infer<typeof ResearchStatus>;
export const ResearchRun = z.object({
  id: Id,
  userId: Id,
  rankingBatchId: Id,
  profileVersion: z.number().int().nonnegative(),
  opportunity: KnowledgeOpportunity,
  status: ResearchStatus,
  depth: ResearchDepth,
  budget: ResearchBudget,
  usage: ResearchBudget,
  createdAt: IsoTime,
  updatedAt: IsoTime,
});
export type ResearchRun = z.infer<typeof ResearchRun>;

export const RankingResult = z.object({
  batch: RankingBatch,
  runs: ResearchRun.array(),
});
export type RankingResult = z.infer<typeof RankingResult>;
