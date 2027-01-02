import { z } from "zod";
import {
  CurriculumProposal,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import {
  SessionResearchRequest,
  SessionResearchPacket,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import { LessonPublicView } from "@baymax/contracts/learning-sessions/lesson-draft";

export const validateCurriculumProposal = (value: unknown) =>
  CurriculumProposal.parse(value);
export const validateCurriculumRevision = (value: unknown) =>
  CurriculumRevision.parse(value);
export const validateSavedCurricula = (value: unknown) =>
  CurriculumRevision.array().parse(value);
export const validateSessionResearch = (value: unknown) =>
  SessionResearchPacket.parse(value);
const PreparedResearch = z
  .object({ request: SessionResearchRequest, packet: SessionResearchPacket })
  .strict();
export type PreparedResearch = z.infer<typeof PreparedResearch>;
export const validatePreparedResearch = (value: unknown) =>
  PreparedResearch.parse(value);
const LessonBlocked = z
  .object({
    kind: z.literal("blocked"),
    runId: z.string().min(1).max(120).optional(),
    reason: z.string().trim().min(1).max(4000),
  })
  .strict();
const LessonDraftReply = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("preview"),
      runId: z.string().min(1).max(120),
      lesson: LessonPublicView,
    })
    .strict(),
  LessonBlocked,
]);
const LessonApprovalReply = z.union([LessonPublicView, LessonBlocked]);
export const validateLessonDraftReply = (value: unknown) =>
  LessonDraftReply.parse(value);
export const validateLessonApprovalReply = (value: unknown) =>
  LessonApprovalReply.parse(value);
