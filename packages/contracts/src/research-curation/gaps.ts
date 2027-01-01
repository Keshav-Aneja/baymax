import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { EvidenceBundle } from "./evidence";
export const ResearchGapType = z.enum([
  "evidence",
  "mechanism",
  "prerequisite",
  "contradiction",
  "applicability",
  "perspective",
  "freshness",
]);
export const ResearchGap = z.object({
  id: Id,
  userId: Id,
  runId: Id,
  type: ResearchGapType,
  question: z.string().min(1).max(1000),
  query: z.string().min(1).max(300),
  questionId: Id.optional(),
  claimIds: Id.array(),
  importance: z.number().min(0).max(1),
  estimatedInformationGain: z.number().min(0).max(1),
  estimatedCost: z.number().positive(),
  priority: z.number().nonnegative(),
  blocking: z.boolean(),
  retrievable: z.boolean(),
  status: z.enum([
    "open",
    "investigating",
    "resolved",
    "deferred",
    "unresolvable",
  ]),
  documentLimit: z.number().int().min(0).max(200),
  resolution: z.string().max(1000).optional(),
  followup: EvidenceBundle.optional(),
  updatedAt: IsoTime,
});
export type ResearchGap = z.infer<typeof ResearchGap>;
export const GapReport = z.object({
  userId: Id,
  runId: Id,
  version: z.number().int().positive(),
  gaps: ResearchGap.array(),
  quality: z.enum(["ready", "qualified", "blocked"]),
  unresolvedGapIds: Id.array(),
  stopReason: z.enum([
    "complete",
    "research-budget-exhausted",
    "no-high-value-resolvable-gaps",
    "bounded-research-limit",
  ]),
  updatedAt: IsoTime,
});
export type GapReport = z.infer<typeof GapReport>;
export const GapResolutionRequest = z
  .object({
    maxFollowups: z.number().int().min(0).max(10).default(3),
    minimumPriority: z.number().min(0).max(1).default(0.2),
  })
  .strict();
export type GapResolutionRequest = z.infer<typeof GapResolutionRequest>;
