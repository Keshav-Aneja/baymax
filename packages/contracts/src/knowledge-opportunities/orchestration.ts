import { z } from "zod";
import { SearchProvider } from "./research-gateway";
import { Id, IsoTime } from "../user-preference-engine/identity";
export const MonitorRequest = z
  .object({
    mode: z.literal("continuous"),
    maxSources: z.number().int().min(1).max(20).default(10),
  })
  .strict();
export const PersonalizedRequest = z
  .object({
    mode: z.literal("personalized"),
    maxMinutes: z.number().int().min(1).max(180).default(15),
    maxQueries: z.number().int().min(1).max(20).default(10),
    maxExternalQueries: z.number().int().min(0).max(5).default(0),
    useModel: z.boolean().default(false),
    externalProviders: z
      .array(SearchProvider)
      .min(1)
      .max(5)
      .refine((p) => new Set(p).size === p.length, "Duplicate provider")
      .optional(),
  })
  .strict();
export type MonitorRequest = z.infer<typeof MonitorRequest>;
export type PersonalizedRequest = z.infer<typeof PersonalizedRequest>;
export const DiscoveryRunRequest = z.discriminatedUnion("mode", [
  MonitorRequest,
  PersonalizedRequest,
]);
export type DiscoveryRunRequest = z.infer<typeof DiscoveryRunRequest>;
export const QueryAdvice = z
  .object({
    queries: z
      .array(
        z
          .object({ intentId: Id, query: z.string().trim().min(1).max(300) })
          .strict(),
      )
      .max(10),
  })
  .strict();
export type QueryAdvice = z.infer<typeof QueryAdvice>;
export const DiscoveryRunMetrics = z.object({
  sourcePolls: z.number().int().nonnegative(),
  sourceFailures: z.number().int().nonnegative(),
  inserted: z.number().int().nonnegative(),
  revised: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  queries: z.number().int().nonnegative(),
  externalQueries: z.number().int().nonnegative(),
  modelCalls: z.number().int().nonnegative(),
  opportunities: z.number().int().nonnegative(),
  qualified: z.number().int().nonnegative(),
  distinctDocuments: z.number().int().nonnegative(),
  distinctSources: z.number().int().nonnegative(),
  plannedMinutes: z.number().int().nonnegative(),
  explorationMinutes: z.number().int().nonnegative(),
  qualificationRate: z.number().min(0).max(1),
});
export type DiscoveryRunMetrics = z.infer<typeof DiscoveryRunMetrics>;
export const DiscoveryRun = z.object({
  id: Id,
  userId: Id,
  mode: z.enum(["continuous", "personalized"]),
  status: z.enum(["running", "succeeded", "partial", "failed"]),
  startedAt: IsoTime,
  finishedAt: IsoTime.optional(),
  profileVersion: z.number().int().nonnegative().optional(),
  planId: Id.optional(),
  request: DiscoveryRunRequest,
  metrics: DiscoveryRunMetrics,
  sourceRunIds: z.array(Id),
  toolExecutionIds: z.array(Id).optional(),
  opportunityIds: z.array(Id),
  qualifiedOpportunityIds: z.array(Id),
  errors: z.array(
    z.object({ stage: z.string().max(100), code: z.string().max(100) }),
  ),
});
export type DiscoveryRun = z.infer<typeof DiscoveryRun>;
export const OpportunityFeedbackInput = z
  .object({ opportunityId: Id, rating: z.enum(["useful", "not-useful"]) })
  .strict();
export type OpportunityFeedbackInput = z.infer<typeof OpportunityFeedbackInput>;
export const OpportunityFeedback = OpportunityFeedbackInput.extend({
  userId: Id,
  recordedAt: IsoTime,
  sourceIds: z.array(Id),
});
export type OpportunityFeedback = z.infer<typeof OpportunityFeedback>;
export const DiscoveryEvaluation = z.object({
  feedbackCount: z.number().int().nonnegative(),
  usefulCount: z.number().int().nonnegative(),
  sourceYield: z.array(
    z.object({
      sourceId: Id,
      qualifiedOpportunities: z.number().int().nonnegative(),
      useful: z.number().int().nonnegative(),
      notUseful: z.number().int().nonnegative(),
    }),
  ),
});
export type DiscoveryEvaluation = z.infer<typeof DiscoveryEvaluation>;
