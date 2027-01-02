import { EmergingOrigin } from "./emerging";
import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
export const OpportunityStatus = z.enum([
  "discovered",
  "qualified",
  "deferred",
  "selected",
  "expired",
  "consumed",
]);
export type OpportunityStatus = z.infer<typeof OpportunityStatus>;
export const CandidateDocument = z.object({
  documentId: Id,
  documentVersion: z.number().int().positive(),
  sourceIds: z.array(Id).min(1),
  discoveryOrigins: EmergingOrigin.array().max(10).optional(),
  score: z.number().min(0).max(1),
  methods: z
    .array(
      z.enum([
        "full-text",
        "lexical-similarity",
        "semantic-vector",
        "direct-reference",
      ]),
    )
    .min(1),
});
export type CandidateDocument = z.infer<typeof CandidateDocument>;
export const KnowledgeOpportunity = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  title: z.string().min(1),
  learningIntentId: Id.optional(),
  hypothesisId: Id.optional(),
  candidateDocumentIds: z.array(Id),
  candidates: CandidateDocument.array(),
  topicIds: z.array(Id),
  origin: z.enum([
    "learning_plan",
    "source_discovery",
    "exploration",
    "user_import",
  ]),
  status: OpportunityStatus,
  discoveredAt: IsoTime,
  updatedAt: IsoTime,
  expiresAt: IsoTime.optional(),
  discoveryReason: z.string().min(1),
  evidenceIds: z.array(Id),
  priority: z.number().min(0).max(1),
  estimatedMinutes: z.number().int().positive(),
  selectionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type KnowledgeOpportunity = z.infer<typeof KnowledgeOpportunity>;
export const BuildOpportunityRequest = z
  .object({
    planId: Id,
    hypothesisIds: z.array(Id).max(20).default([]),
    maxQueries: z.number().int().min(0).max(20).default(10),
    maxCandidatesPerIntent: z.number().int().min(1).max(10).default(5),
  })
  .strict();
export type BuildOpportunityRequest = z.infer<typeof BuildOpportunityRequest>;
export const OpportunityBuildResult = z.object({
  profileVersion: z.number().int().nonnegative(),
  queries: z.number().int().nonnegative(),
  opportunities: KnowledgeOpportunity.array(),
});
export type OpportunityBuildResult = z.infer<typeof OpportunityBuildResult>;
export const DirectOpportunityInput = z
  .object({
    title: z.string().trim().min(1).max(500),
    documentIds: z.array(Id).min(1).max(10),
    topicIds: z.array(Id).min(1).max(10),
    estimatedMinutes: z.number().int().min(1).max(60),
  })
  .strict();
export type DirectOpportunityInput = z.infer<typeof DirectOpportunityInput>;
export const OpportunityTransition = z
  .object({
    id: Id,
    status: z.enum(["selected", "deferred", "consumed", "expired"]),
    maxMinutes: z.number().int().min(1).max(180).optional(),
  })
  .strict();
export type OpportunityTransition = z.infer<typeof OpportunityTransition>;
