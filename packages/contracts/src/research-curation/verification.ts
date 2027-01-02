import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
export const SemanticRelation = z.enum([
  "supports",
  "contradicts",
  "qualifies",
  "unrelated",
  "uncertain",
]);
export type SemanticRelation = z.infer<typeof SemanticRelation>;
export const VerificationMode = z.enum(["deterministic", "semantic"]);
export type VerificationMode = z.infer<typeof VerificationMode>;
export const VerificationRequest = z
  .object({
    mode: VerificationMode.default("deterministic"),
    maxPairs: z.number().int().min(1).max(60).default(30),
    // Explicit owner-supplied consent for sending these approved passages to the configured model.
    consent: z.boolean().default(false),
    maxTokens: z.number().int().min(0).max(16000).default(0),
    maxCostMicros: z.number().int().min(0).max(1_000_000).default(0),
  })
  .strict();
export type VerificationRequest = z.infer<typeof VerificationRequest>;
export const PairDecision = z
  .object({
    pairId: Id,
    relation: SemanticRelation,
    excerpt: z.string().max(1200),
  })
  .strict();
export type PairDecision = z.infer<typeof PairDecision>;
export const SemanticDecisions = z
  .object({ decisions: PairDecision.array().max(60) })
  .strict();
export type SemanticDecisions = z.infer<typeof SemanticDecisions>;
export const MethodIndicators = z
  .object({
    studyDesign: z.boolean(),
    sampleOrDataset: z.boolean(),
    baseline: z.boolean(),
    conditions: z.boolean(),
    limitations: z.boolean(),
    scope: z.enum([
      "not-assessed",
      "abstract-only",
      "reported-method-indicators",
    ]),
  })
  .strict();
export type MethodIndicators = z.infer<typeof MethodIndicators>;
export const PairVerification = z
  .object({
    pairId: Id,
    claimId: Id,
    passageId: Id,
    documentId: Id,
    documentVersion: z.number().int().positive(),
    fingerprint: z.string().length(64),
    relation: SemanticRelation,
    method: z.enum(["literal", "semantic", "unassessed"]),
    lineage: Id,
    status: z.enum(["current", "needs-review"]),
    methods: MethodIndicators,
  })
  .strict();
export type PairVerification = z.infer<typeof PairVerification>;
export const VerificationReport = z
  .object({
    userId: Id,
    runId: Id,
    bundleVersion: z.number().int().positive(),
    profileVersion: z.number().int().nonnegative(),
    mode: VerificationMode,
    status: z.enum(["complete", "partial", "needs-review", "in-progress"]),
    checkedAt: IsoTime,
    pairs: PairVerification.array().max(60),
    metrics: z
      .object({
        pairs: z.number().int().nonnegative(),
        assessed: z.number().int().nonnegative(),
        cached: z.number().int().nonnegative(),
        stale: z.number().int().nonnegative(),
        supported: z.number().int().nonnegative(),
        contradicted: z.number().int().nonnegative(),
        qualified: z.number().int().nonnegative(),
        uncertain: z.number().int().nonnegative(),
        chargedTokens: z.number().int().nonnegative(),
        chargedCostMicros: z.number().int().nonnegative(),
        modelCalls: z.number().int().nonnegative(),
      })
      .strict(),
    limitations: z.array(z.string()).max(15),
  })
  .strict();
export type VerificationReport = z.infer<typeof VerificationReport>;
