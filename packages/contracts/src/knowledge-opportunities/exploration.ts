import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
export const DocumentEvidence = z.object({
  documentId: Id,
  documentVersion: z.number().int().positive(),
});
export type DocumentEvidence = z.infer<typeof DocumentEvidence>;
export const ExplorationHypothesis = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  editionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["adjacent", "cross-domain", "emerging", "serendipity"]),
  relationship: z.enum([
    "extends",
    "analogous_to",
    "shares_underlying_principle",
    "potential_connection",
  ]),
  anchorTopicId: Id.optional(),
  targetTopicId: Id.optional(),
  targetLabel: z.string().min(1),
  reason: z.string().min(1),
  verification: z.literal("unverified"),
  profileEvidenceIds: z.array(Id),
  documents: DocumentEvidence.array(),
  estimatedMinutes: z.number().int().positive(),
  createdAt: IsoTime,
  status: z.enum(["proposed", "interesting", "dismissed", "skipped"]),
  feedbackAt: IsoTime.optional(),
  fingerprint: z.string().length(64),
});
export type ExplorationHypothesis = z.infer<typeof ExplorationHypothesis>;
export const ExplorationRequest = z
  .object({
    maxHypotheses: z.number().int().min(1).max(20).default(10),
    maxMinutes: z.number().int().min(1).max(180).optional(),
  })
  .strict();
export type ExplorationRequest = z.infer<typeof ExplorationRequest>;
export const HypothesisFeedback = z
  .object({
    hypothesisId: Id,
    rating: z.enum(["interesting", "dismissed", "skipped"]),
  })
  .strict();
export type HypothesisFeedback = z.infer<typeof HypothesisFeedback>;
