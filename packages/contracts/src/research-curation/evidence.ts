import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Document, PassageLocator } from "../knowledge-opportunities";

export const EvidencePassage = z.object({
  id: Id,
  documentId: Id,
  documentVersion: z.number().int().positive(),
  scope: z.string(),
  sourceIds: Id.array().min(1),
  field: z.enum(["title", "description"]),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  text: z.string().min(1).max(1200),
  canonicalUrl: Document.shape.content.shape.canonicalUrl,
  documentType: Document.shape.content.shape.type,
  independenceGroupId: Id,
  quarantined: z.boolean(),
  locator: PassageLocator.optional(),
});
export type EvidencePassage = z.infer<typeof EvidencePassage>;
export const ClaimKind = z.enum(["factual", "opinion", "hypothesis"]);
export const EvidenceRelationship = z.enum([
  "supports",
  "contradicts",
  "qualifies",
  "contextualizes",
]);
export const ClaimDraft = z.object({
  statement: z.string().trim().min(5).max(1200),
  kind: ClaimKind,
  references: z
    .array(z.object({ passageId: Id, relationship: EvidenceRelationship }))
    .min(1)
    .max(50),
});
export type ClaimDraft = z.infer<typeof ClaimDraft>;
export const ExtractionOutput = z.object({
  claims: ClaimDraft.array().max(100),
});
export type ExtractionOutput = z.infer<typeof ExtractionOutput>;
export const ResearchClaim = z.object({
  id: Id,
  version: z.number().int().positive(),
  statement: z.string().min(5).max(1200),
  kind: ClaimKind,
  scope: z.enum(["source-reported", "proposed"]),
  conceptIds: Id.array(),
  createdAt: IsoTime,
});
export type ResearchClaim = z.infer<typeof ResearchClaim>;
export const EvidenceReference = z.object({
  id: Id,
  claimId: Id,
  documentId: Id,
  documentVersion: z.number().int().positive(),
  passageId: Id,
  relationship: EvidenceRelationship,
  evidenceType: z.enum(["source-metadata", "source-fulltext"]),
  independenceGroupId: Id,
  scope: z.array(z.string()),
  limitations: z.array(z.string()),
});
export type EvidenceReference = z.infer<typeof EvidenceReference>;
export const EvidenceStatus = z.enum([
  "supported",
  "partially_supported",
  "contradicted",
  "disputed",
  "insufficient_evidence",
  "non_empirical",
]);
export const ClaimAssessment = z.object({
  id: Id,
  claimId: Id,
  version: z.number().int().positive(),
  status: EvidenceStatus,
  supportGroups: z.number().int().nonnegative(),
  contradictionGroups: z.number().int().nonnegative(),
  referenceIds: Id.array(),
  reasons: z.array(z.string()).min(1),
  evaluatedAt: IsoTime,
});
export type ClaimAssessment = z.infer<typeof ClaimAssessment>;
export const KnowledgeAtom = z.object({
  id: Id,
  version: z.number().int().positive(),
  type: z.enum([
    "concept",
    "mechanism",
    "trade-off",
    "failure-mode",
    "application",
    "relationship",
  ]),
  title: z.string().min(1).max(200),
  canonicalExplanation: z.string().min(1).max(1500),
  conceptIds: Id.array(),
  prerequisiteConceptIds: Id.array(),
  claimIds: Id.array().min(1),
  evidenceReferenceIds: Id.array().min(1),
  applicability: z.array(z.string()),
  limitations: z.array(z.string()),
  difficulty: z.enum(["introductory", "intermediate", "technical", "advanced"]),
  epistemicStatus: z.literal("source-reported"),
  createdAt: IsoTime,
});
export type KnowledgeAtom = z.infer<typeof KnowledgeAtom>;
export const EvidenceBundle = z.object({
  userId: Id,
  runId: Id,
  version: z.number().int().positive(),
  createdAt: IsoTime,
  extraction: z.enum(["deterministic", "model", "fallback"]),
  passages: EvidencePassage.array(),
  claims: ResearchClaim.array(),
  references: EvidenceReference.array(),
  assessments: ClaimAssessment.array(),
  atoms: KnowledgeAtom.array(),
  evidenceCoverage: z.number().min(0).max(1),
  limitations: z.array(z.string()),
});
export type EvidenceBundle = z.infer<typeof EvidenceBundle>;
export const EvidenceRequest = z
  .object({ useModel: z.boolean().default(false) })
  .strict();
export type EvidenceRequest = z.infer<typeof EvidenceRequest>;
