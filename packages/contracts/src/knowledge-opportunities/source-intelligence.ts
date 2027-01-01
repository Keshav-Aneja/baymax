import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";

export const CandidateEvidence = z.object({
  documentId: Id,
  documentVersion: z.number().int().positive(),
  reference: z.string().url(),
});
export const SourceCandidate = z.object({
  id: Id,
  userId: Id,
  origin: z.string().url(),
  evidence: CandidateEvidence.array().min(1).max(30),
  status: z.enum(["candidate", "rejected", "trial", "active", "paused"]),
  sourceId: Id.optional(),
  discoveredAt: IsoTime,
});
export type SourceCandidate = z.infer<typeof SourceCandidate>;

export const SourceEvaluationInput = z
  .object({
    sourceId: Id,
    topic: z.string().trim().min(2).max(240),
  })
  .strict();
export type SourceEvaluationInput = z.infer<typeof SourceEvaluationInput>;
export const SourceEvaluation = z.object({
  sourceId: Id,
  topic: z.string(),
  evaluatedAt: IsoTime,
  sampleSize: z.number().int().nonnegative(),
  relevantDocuments: z.number().int().nonnegative(),
  citedDocuments: z.number().int().nonnegative(),
  primaryTypeDocuments: z.number().int().nonnegative(),
  successfulRuns: z.number().int().nonnegative(),
  failedRuns: z.number().int().nonnegative(),
  evidence: z.array(
    z.object({ documentId: Id, documentVersion: z.number().int().positive() }),
  ),
  // Observed signals, not verified credibility or historical accuracy.
  confidence: z.enum(["insufficient", "limited", "sampled"]),
  unverified: z.array(
    z.enum(["expertise", "accuracy", "originality", "educational-value"]),
  ),
});
export type SourceEvaluation = z.infer<typeof SourceEvaluation>;
export const CandidateDecision = z
  .object({
    candidateId: Id,
    status: z.enum(["rejected", "trial", "active", "paused"]),
    sourceId: Id.optional(),
  })
  .strict();
export type CandidateDecision = z.infer<typeof CandidateDecision>;
export const MonitoringDecision = z
  .object({
    sourceId: Id,
    status: z.enum(["trial", "active", "paused"]),
  })
  .strict();
export type MonitoringDecision = z.infer<typeof MonitoringDecision>;
