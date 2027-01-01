import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { LearningMode } from "../knowledge-opportunities/learning";

export const ResearchDepth = z.enum(["light", "standard", "deep"]);
export type ResearchDepth = z.infer<typeof ResearchDepth>;
const score = z.number().min(0).max(1);
export const ComponentScores = z.object({
  relevance: score,
  novelty: score,
  learningValue: score,
  evidenceQuality: score,
  transferability: score,
  practicalValue: score,
  timeliness: score,
});
export type ComponentScores = z.infer<typeof ComponentScores>;
export const RankingWeights = ComponentScores.refine(
  (values) => Object.values(values).some((value) => value > 0),
  "At least one nonzero ranking weight is required",
);
export type RankingWeights = z.infer<typeof RankingWeights>;
export const ResearchBudget = z.object({
  maxDocuments: z.number().int().min(0).max(200),
  maxIterations: z.number().int().min(0).max(100),
  maxTokens: z.number().int().min(0).max(1_000_000),
  maxCostMicros: z.number().int().min(0).max(100_000_000),
});
export type ResearchBudget = z.infer<typeof ResearchBudget>;

export const RankRequest = z
  .object({
    mode: LearningMode.default("mastery"),
    maxRuns: z.number().int().min(0).max(20).default(5),
    budget: ResearchBudget.default({
      maxDocuments: 20,
      maxIterations: 10,
      maxTokens: 0,
      maxCostMicros: 0,
    }),
    weights: RankingWeights.optional(),
  })
  .strict();
export type RankRequest = z.infer<typeof RankRequest>;

export const RankingDecision = z.object({
  opportunityId: Id,
  profileVersion: z.number().int().nonnegative(),
  policyVersion: z.string(),
  stage: z.enum(["pre_research", "post_research"]),
  componentScores: ComponentScores,
  overallScore: score,
  reasons: z.array(z.string()).min(1),
  decision: z.enum(["research", "defer", "reject"]),
  researchDepth: ResearchDepth,
  reservedBudget: ResearchBudget.optional(),
});
export type RankingDecision = z.infer<typeof RankingDecision>;

export const RankingBatch = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  policyVersion: z.string(),
  rankedAt: IsoTime,
  request: RankRequest,
  decisions: z.array(RankingDecision),
  allocatedBudget: ResearchBudget,
});
export type RankingBatch = z.infer<typeof RankingBatch>;
