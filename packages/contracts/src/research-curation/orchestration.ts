import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { RankRequest, ResearchBudget } from "./ranking";
import { ResearchStatus } from "./runs";
import { KnowledgePackage } from "./curation";
import { PackageFreshness } from "./memory";
export const ResearchCycleRequest = z
  .object({
    id: Id,
    mode: z.enum(["continuous", "personalized"]).default("personalized"),
    ranking: RankRequest.default({
      mode: "mastery",
      maxRuns: 3,
      budget: {
        maxDocuments: 12,
        maxIterations: 6,
        maxTokens: 0,
        maxCostMicros: 0,
      },
    }),
    maxMinutes: z.number().int().min(1).max(180).default(30),
    useModel: z.boolean().default(false),
    runIds: Id.array()
      .max(20)
      .refine((ids) => new Set(ids).size === ids.length)
      .default([]),
  })
  .strict();
export type ResearchCycleRequest = z.infer<typeof ResearchCycleRequest>;
export const CycleRunResult = z.object({
  runId: Id,
  status: ResearchStatus,
  reason: z.string().optional(),
  packageId: Id.optional(),
});
export type CycleRunResult = z.infer<typeof CycleRunResult>;
export const ResearchCycleMetrics = z.object({
  allocated: ResearchBudget,
  used: ResearchBudget,
  completedRuns: z.number().int().nonnegative(),
  blockedRuns: z.number().int().nonnegative(),
  reusedDocuments: z.number().int().nonnegative(),
  attributedClaims: z.number().int().nonnegative(),
  unresolvedClaims: z.number().int().nonnegative(),
  selectedAtoms: z.number().int().nonnegative(),
  qualifiedPackages: z.number().int().nonnegative(),
  elapsedMs: z.number().nonnegative(),
});
export type ResearchCycleMetrics = z.infer<typeof ResearchCycleMetrics>;
export const ResearchCycle = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  request: ResearchCycleRequest,
  status: z.enum(["running", "completed", "partial"]),
  ranked: z.boolean(),
  runIds: Id.array(),
  results: CycleRunResult.array(),
  metrics: ResearchCycleMetrics,
  startedAt: IsoTime,
  updatedAt: IsoTime,
  retryable: z.boolean(),
  failure: z.string().optional(),
});
export type ResearchCycle = z.infer<typeof ResearchCycle>;
export const ResearchHandoff = z.object({
  contractVersion: z.literal(1),
  runId: Id,
  ready: z.boolean(),
  quality: z.enum(["qualified", "blocked"]),
  package: KnowledgePackage.optional(),
  freshness: PackageFreshness,
  reasons: z.string().array(),
  checkedAt: IsoTime,
});
export type ResearchHandoff = z.infer<typeof ResearchHandoff>;
export const ResearchFeedback = z
  .object({
    id: Id,
    runId: Id,
    kind: z.enum([
      "useful",
      "too_long",
      "too_basic",
      "too_advanced",
      "not_relevant",
      "unclear_evidence",
    ]),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();
export type ResearchFeedback = z.infer<typeof ResearchFeedback>;
export const RecordedResearchFeedback = ResearchFeedback.extend({
  userId: Id,
  createdAt: IsoTime,
});
export type RecordedResearchFeedback = z.infer<typeof RecordedResearchFeedback>;
export const ResearchEvaluation = z.object({
  cycles: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  packages: z.number().int().nonnegative(),
  attributionCoverage: z.number().min(0).max(1),
  feedbackCounts: z.partialRecord(
    ResearchFeedback.shape.kind,
    z.number().int().nonnegative(),
  ),
  limitations: z.string().array(),
});
export type ResearchEvaluation = z.infer<typeof ResearchEvaluation>;
