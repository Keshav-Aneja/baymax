import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";
import { PublicAssessmentQuestion } from "../user-preference-engine/responses";
import { LessonAction, LessonGap } from "../research-curation/lesson";
export const NextRequest = z
  .object({
    maxMinutes: z.number().int().min(1).max(180),
    preference: z.enum(["bridge", "challenge", "alternate"]).optional(),
  })
  .strict();
export type NextRequest = z.infer<typeof NextRequest>;
const reason = z.string().min(1).max(500);
const offer = z
  .object({
    kind: z.literal("offer"),
    runId: Id,
    unitId: Id,
    outcome: z.string().min(1).max(500),
    why: reason,
    minutes: z.number().int().positive(),
    scope: z.enum(["ready", "partial"]),
    remaining: Id.array().max(32),
  })
  .strict();
export const LearningOffer = z.discriminatedUnion("kind", [
  offer,
  z
    .object({
      kind: z.literal("unavailable"),
      reason,
      nextAction: LessonAction,
    })
    .strict(),
]);
export type LearningOffer = z.infer<typeof LearningOffer>;
export const OpenSessionRequest = z
  .object({ id: Id, runId: Id, unitId: Id })
  .strict();
export type OpenSessionRequest = z.infer<typeof OpenSessionRequest>;
export const PublicCitation = z
  .object({
    documentId: Id,
    version: z.number().int().positive(),
    source: z.string().url(),
    exactText: z.string().min(1).max(1200),
  })
  .strict();
export const PublicBlock = z
  .object({
    kind: z.enum(["explanation", "example", "limitation"]),
    text: z.string().min(1).max(1200),
    citations: PublicCitation.array().min(1).max(16),
  })
  .strict();
export const SessionView = z
  .object({
    id: Id,
    runId: Id,
    unitId: Id,
    promise: z.string().min(1).max(500),
    why: reason,
    scope: z.enum(["ready", "partial"]),
    omissions: LessonGap.array().max(32),
    minutes: z.number().int().positive(),
    blocks: PublicBlock.array().min(1).max(12),
    question: PublicAssessmentQuestion,
  })
  .strict();
export type SessionView = z.infer<typeof SessionView>;
export const SessionSnapshot = z
  .object({
    id: Id,
    ownerId: Id,
    runId: Id,
    unitId: Id,
    materialId: Id,
    materialRevision: Id,
    contentRevision: Id,
    profileVersion: z.number().int().nonnegative(),
    questionId: Id,
    questionRevision: Id,
    conceptId: Id,
    objectiveKey: Id,
    minutes: z.number().int().positive(),
    level: Depth,
    criterionIds: Id.array().min(1).max(32),
    why: reason,
    scope: z.enum(["ready", "partial"]),
    createdAt: IsoTime,
  })
  .strict();
export type SessionSnapshot = z.infer<typeof SessionSnapshot>;
export const SessionFeedback = z.enum([
  "too_basic",
  "too_advanced",
  "too_long",
  "unclear_evidence",
  "not_relevant",
  "useful",
]);
export const SessionEventInput = z.discriminatedUnion("kind", [
  z.object({ id: Id, kind: z.literal("opened") }).strict(),
  z.object({ id: Id, kind: z.literal("completed") }).strict(),
  z
    .object({ id: Id, kind: z.literal("feedback"), value: SessionFeedback })
    .strict(),
]);
export type SessionEventInput = z.infer<typeof SessionEventInput>;
const eventBase = { id: Id, ownerId: Id, sessionId: Id, recordedAt: IsoTime };
export const SessionEvent = z.discriminatedUnion("kind", [
  z.object({ ...eventBase, kind: z.literal("opened") }).strict(),
  z.object({ ...eventBase, kind: z.literal("completed") }).strict(),
  z
    .object({
      ...eventBase,
      kind: z.literal("feedback"),
      value: SessionFeedback,
    })
    .strict(),
  z
    .object({
      ...eventBase,
      kind: z.literal("result"),
      eventId: Id,
      profileVersion: z.number().int().nonnegative(),
      transfer: z.boolean(),
    })
    .strict(),
]);
export type SessionEvent = z.infer<typeof SessionEvent>;
export const ResultRequest = z.object({ eventId: Id }).strict();
export type ResultRequest = z.infer<typeof ResultRequest>;
export const SessionEventReceipt = z
  .object({ id: Id, duplicate: z.boolean() })
  .strict();
export const ResultReceipt = z
  .object({
    id: Id,
    eventId: Id,
    duplicate: z.boolean(),
    nextAction: z.literal("replan"),
    profileVersion: z.number().int().nonnegative(),
  })
  .strict();
export type ResultReceipt = z.infer<typeof ResultReceipt>;
