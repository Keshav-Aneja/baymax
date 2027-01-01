import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { RankingDecision } from "./ranking";

export const SynthesisFinding = z.object({
  id: Id,
  kind: z.enum([
    "consensus",
    "context_dependent",
    "competing_interpretations",
    "derived_insight",
  ]),
  text: z.string().min(1).max(2400),
  claimIds: Id.array().min(1),
  evidenceReferenceIds: Id.array(),
  epistemicStatus: z.enum([
    "source_reported",
    "disputed",
    "unresolved",
    "inference",
  ]),
  limitations: z.array(z.string()).min(1),
});
export type SynthesisFinding = z.infer<typeof SynthesisFinding>;
export const KnowledgeRelationship = z.object({
  id: Id,
  claimIds: Id.array().min(2),
  conceptIds: Id.array(),
  relationship: z.enum([
    "equivalent_wording",
    "complementary",
    "contradiction",
    "proposed_connection",
  ]),
  confidence: z.enum(["textual", "provisional"]),
  evidenceReferenceIds: Id.array(),
});
export type KnowledgeRelationship = z.infer<typeof KnowledgeRelationship>;
export const SynthesisAdvice = z.object({
  connections: z
    .array(
      z.object({
        claimIds: Id.array().min(2).max(5),
        kind: z.enum([
          "complementary",
          "possible_equivalence",
          "possible_conflict",
        ]),
      }),
    )
    .max(20),
});
export type SynthesisAdvice = z.infer<typeof SynthesisAdvice>;
export const CanonicalSynthesis = z.object({
  id: Id,
  version: z.number().int().positive(),
  runId: Id,
  userId: Id,
  reuseScope: z.string(),
  sourceDocumentVersions: z.array(
    z.object({ documentId: Id, documentVersion: z.number().int().positive() }),
  ),
  findings: SynthesisFinding.array(),
  relationships: KnowledgeRelationship.array(),
  unresolvedClaimIds: Id.array(),
  postRanking: RankingDecision,
  generatedBy: z.enum(["deterministic", "model-assisted", "fallback"]),
  createdAt: IsoTime,
});
export type CanonicalSynthesis = z.infer<typeof CanonicalSynthesis>;
export const SynthesisRequest = z
  .object({ useModel: z.boolean().default(false) })
  .strict();
export type SynthesisRequest = z.infer<typeof SynthesisRequest>;
