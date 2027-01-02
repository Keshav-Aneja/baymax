import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import {
  ProgressionEvidenceKind,
  ReviewedCurriculumAttempt,
} from "./progression";

const text = (max: number) => z.string().trim().min(1).max(max);
const revision = z.number().int().positive();
const ExerciseCriterion = z
  .object({
    id: Id,
    meaningRevision: Id,
    description: text(2000),
  })
  .strict();

// This complete private binding is derived from owner-approved rich artifacts,
// never accepted from an HTTP client.
export const ApprovedExerciseBinding = z
  .object({
    ownerId: Id,
    curriculumId: Id,
    curriculumRevision: revision,
    outcomeId: Id,
    meaningRevision: Id,
    lessonRevision: Id,
    unitId: Id.optional(),
    unitRevision: Id.optional(),
    rubricRevision: Id,
    outcomeRubricRevision: Id,
    sessionId: Id,
    taskVariantId: Id,
    variantFingerprint: Id,
    kind: ProgressionEvidenceKind,
    taskNovelty: z.enum(["unseen", "seen", "unknown"]),
    materiallyDifferent: z.boolean(),
    hintCount: z.number().int().nonnegative(),
    criteria: ExerciseCriterion.array().min(1).max(12),
    prompt: text(1200),
    referenceAnswer: text(1600),
    gradingRubric: text(500).array().min(1).max(8),
  })
  .strict()
  .refine(
    (binding) =>
      (binding.unitId === undefined) === (binding.unitRevision === undefined),
    "Complete unit identity required",
  )
  .refine(
    (binding) =>
      new Set(binding.criteria.map((criterion) => criterion.id)).size ===
      binding.criteria.length,
    "Duplicate exercise criteria",
  );
export type ApprovedExerciseBinding = z.infer<typeof ApprovedExerciseBinding>;

export const FreeResponseSubmission = z
  .object({
    attemptId: Id,
    lessonRevision: Id,
    unitId: Id.optional(),
    answer: text(6000),
  })
  .strict();
export type FreeResponseSubmission = z.infer<typeof FreeResponseSubmission>;
export const FreeResponseAdviceRequest = z
  .object({
    requestId: Id,
    modelConsent: z.literal(true),
  })
  .strict();
export type FreeResponseAdviceRequest = z.infer<
  typeof FreeResponseAdviceRequest
>;
export const FreeResponseReviewRequest = z
  .object({
    answerRevision: Id,
    rubricRevision: Id,
    adviceRevision: Id,
    approved: z.literal(true),
  })
  .strict();
export type FreeResponseReviewRequest = z.infer<
  typeof FreeResponseReviewRequest
>;

export const ResponseFeedbackProposal = z
  .object({
    scores: z
      .object({
        criterionId: Id,
        result: z.enum(["pass", "fail", "uncertain"]),
        feedback: text(600),
      })
      .strict()
      .array()
      .min(1)
      .max(12),
    summary: text(1200),
  })
  .strict();
export type ResponseFeedbackProposal = z.infer<typeof ResponseFeedbackProposal>;
const Advice = ResponseFeedbackProposal.extend({
  revision: Id,
  policyVersion: Id,
  advisedAt: IsoTime,
}).strict();
const Base = z.object({
  ownerId: Id,
  attemptId: Id,
  binding: ApprovedExerciseBinding,
  answer: text(6000),
  answerRevision: Id,
  submittedAt: IsoTime,
});
export const FreeResponseAttempt = z.discriminatedUnion("status", [
  Base.extend({ status: z.literal("submitted") }).strict(),
  Base.extend({
    status: z.literal("grading"),
    requestId: Id,
    claimedAt: IsoTime,
  }).strict(),
  Base.extend({
    status: z.literal("advice-blocked"),
    requestId: Id,
    reason: text(500),
  }).strict(),
  Base.extend({
    status: z.literal("advice-ready"),
    requestId: Id,
    advice: Advice,
  }).strict(),
  Base.extend({
    status: z.literal("reviewed"),
    requestId: Id,
    advice: Advice,
    reviewedAt: IsoTime,
    evidence: ReviewedCurriculumAttempt,
  }).strict(),
]);
export type FreeResponseAttempt = z.infer<typeof FreeResponseAttempt>;

/** No answer key, raw rubric or private evidence is exposed in this view. */
export const FreeResponseReceipt = z
  .object({
    attemptId: Id,
    lessonRevision: Id,
    unitId: Id.optional(),
    unitRevision: Id.optional(),
    rubricRevision: Id,
    answerRevision: Id,
    submittedAt: IsoTime,
    status: z.enum([
      "submitted",
      "grading",
      "advice-blocked",
      "advice-ready",
      "reviewed",
    ]),
    adviceRevision: Id.optional(),
    feedback: ResponseFeedbackProposal.optional(),
    evidenceId: Id.optional(),
    reason: text(500).optional(),
  })
  .strict();
export type FreeResponseReceipt = z.infer<typeof FreeResponseReceipt>;
