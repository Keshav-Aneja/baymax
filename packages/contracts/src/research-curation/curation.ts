import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import {
  KnowledgeAtom,
  ResearchClaim,
  EvidenceReference,
  EvidencePassage,
} from "./evidence";
import { LearningMode } from "../knowledge-opportunities";
export const CurationRequest = z
  .object({
    runIds: Id.array()
      .min(1)
      .max(20)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Run IDs must be unique",
      ),
    maxMinutes: z.number().int().min(1).max(180).default(30),
    mode: LearningMode.optional(),
  })
  .strict();
export type CurationRequest = z.infer<typeof CurationRequest>;
export const CurationDecision = z.object({
  runId: Id,
  atomId: Id.optional(),
  outcome: z.enum(["selected", "deferred", "excluded"]),
  reason: z.string().min(1),
});
export type CurationDecision = z.infer<typeof CurationDecision>;
export const CuratedAtom = z.object({
  runId: Id,
  atom: KnowledgeAtom,
  claims: ResearchClaim.array().min(1),
  evidence: EvidenceReference.array().min(1),
  passages: EvidencePassage.array().min(1),
  estimatedMinutes: z.number().int().positive(),
  personalizationReasons: z.string().array().min(1),
});
export type CuratedAtom = z.infer<typeof CuratedAtom>;
export const KnowledgePackage = z.object({
  id: Id,
  userId: Id,
  version: z.number().int().positive(),
  contractVersion: z.literal(1),
  profileVersion: z.number().int().nonnegative(),
  researchRunIds: Id.array().min(1),
  opportunityIds: Id.array().min(1),
  learningIntentIds: Id.array(),
  mode: LearningMode,
  learningObjectives: z.string().array().min(1),
  sequence: CuratedAtom.array(),
  targetConceptIds: Id.array(),
  prerequisiteConceptIds: Id.array(),
  assumedKnowledge: Id.array(),
  misconceptions: z
    .object({
      conceptId: Id,
      label: z.string(),
      evidenceIds: z.string().array(),
    })
    .array(),
  takeaways: z.string().array(),
  limitations: z.string().array().min(1),
  openQuestions: z.string().array(),
  decisions: CurationDecision.array(),
  maxMinutes: z.number().int().positive(),
  estimatedMinutes: z.number().int().nonnegative(),
  quality: z.enum(["qualified", "blocked"]),
  createdAt: IsoTime,
});
export type KnowledgePackage = z.infer<typeof KnowledgePackage>;
