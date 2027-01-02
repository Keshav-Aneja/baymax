import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";

export const ProgressionEvidenceKind = z.enum([
  "formative",
  "transfer",
  "delayed-recall",
]);
export type ProgressionEvidenceKind = z.infer<typeof ProgressionEvidenceKind>;

const ProgressionCriterion = z
  .object({
    id: Id,
    meaningRevision: Id,
    requiredEvidence: ProgressionEvidenceKind,
    unitId: Id.optional(),
    unitRevision: Id.optional(),
  })
  .strict();

const ProgressionOutcome = z
  .object({
    id: Id,
    meaningRevision: Id,
    rubricRevision: Id,
    level: Depth,
    prerequisites: Id.array().max(32),
    criteria: ProgressionCriterion.array().min(1).max(32),
  })
  .strict();
export type ProgressionOutcome = z.infer<typeof ProgressionOutcome>;

/** A server-derived, already revalidated activity, not a model suggestion. */
const EligibleCurriculumActivity = z
  .object({
    id: Id,
    outcomeId: Id,
    lessonRevision: Id,
    variantFingerprint: Id,
    kind: z.enum(["study", "practice", "review"]),
    minutes: z.number().int().min(1).max(180),
    criterionIds: Id.array().min(1).max(32),
    unitId: Id.optional(),
    unitRevision: Id.optional(),
    prerequisiteCriterionIds: Id.array().max(8).optional(),
    unitOrdinal: z.number().int().min(1).max(6).optional(),
  })
  .strict();
export type EligibleCurriculumActivity = z.infer<
  typeof EligibleCurriculumActivity
>;

/** Private authority projection. Never accept it from a progression HTTP caller. */
export const CurriculumProgressionSnapshot = z
  .object({
    ownerId: Id,
    curriculumId: Id,
    curriculumRevision: z.number().int().positive(),
    currentOutcomeId: Id.optional(),
    currentLessonRevision: Id.optional(),
    selectionVersion: z.number().int().nonnegative().default(0),
    remainingMinutes: z.number().int().min(0).max(180),
    outcomes: ProgressionOutcome.array().min(1).max(256),
    eligibleActivities: EligibleCurriculumActivity.array().max(1000),
  })
  .strict();
export type CurriculumProgressionSnapshot = z.infer<
  typeof CurriculumProgressionSnapshot
>;

const AttemptBinding = z.object({
  evidenceId: Id,
  ownerId: Id,
  curriculumId: Id,
  curriculumRevision: z.number().int().positive(),
  outcomeId: Id,
  meaningRevision: Id,
  lessonRevision: Id,
  unitId: Id.optional(),
  unitRevision: Id.optional(),
  rubricRevision: Id,
  exerciseRubricRevision: Id.optional(),
  sessionId: Id,
  taskVariantId: Id,
  // Fingerprint is content-derived by the reviewer, not a question ID.
  variantFingerprint: Id,
  attemptedAt: IsoTime,
  hintCount: z.number().int().nonnegative(),
  scores: z
    .object({
      criterionId: Id,
      meaningRevision: Id,
      result: z.enum(["pass", "fail", "uncertain"]),
    })
    .strict()
    .array()
    .min(1)
    .max(32),
});

/** No raw answers, raw rubric, key or client-reported score enters this contract. */
export const ReviewedCurriculumAttempt = z.discriminatedUnion("kind", [
  AttemptBinding.extend({
    kind: z.literal("formative"),
    assessmentEventId: Id.optional(),
    reviewerAttestationId: Id.optional(),
  })
    .strict()
    .refine(
      (value) =>
        (value.assessmentEventId === undefined) !==
        (value.reviewerAttestationId === undefined),
      "Formative evidence needs exactly one recognized authority",
    ),
  AttemptBinding.extend({
    kind: z.enum(["transfer", "delayed-recall"]),
    reviewerAttestationId: Id,
    taskNovelty: z.enum(["unseen", "seen", "unknown"]),
    materiallyDifferent: z.boolean(),
  }).strict(),
]);
export type ReviewedCurriculumAttempt = z.infer<
  typeof ReviewedCurriculumAttempt
>;

/** Cross-revision evidence is accepted only by a current authoritative mapping. */
const EvidenceCarry = z
  .object({
    evidenceId: Id,
    fromRevision: z.number().int().positive(),
    toRevision: z.number().int().positive(),
    outcomeId: Id,
    meaningRevision: Id,
    rubricRevision: Id,
  })
  .strict();

export const ProgressionInput = z
  .object({
    snapshot: CurriculumProgressionSnapshot,
    attempts: ReviewedCurriculumAttempt.array().max(2000),
    acceptedCarry: EvidenceCarry.array().max(2000),
    now: IsoTime,
  })
  .strict();
export type ProgressionInput = z.infer<typeof ProgressionInput>;

const DecisionBase = z.object({
  decisionId: Id,
  ownerId: Id,
  curriculumId: Id,
  curriculumRevision: z.number().int().positive(),
  policyVersion: Id,
  currentOutcomeId: Id.optional(),
  currentLessonRevision: Id.optional(),
  selectionVersion: z.number().int().nonnegative(),
  inputEvidenceIds: Id.array().max(2000),
  unitProgress: z
    .object({
      dayOutcomeId: Id,
      unitId: Id,
      unitRevision: Id.optional(),
      criterionId: Id,
      status: z.enum(["not-reviewed", "unresolved", "reviewed-satisfied"]),
    })
    .strict()
    .array()
    .max(1536)
    .optional(),
  evidenceIds: Id.array().max(2000),
  rubricRevisions: Id.array().max(256),
  reason: z.string().min(1).max(500),
  createdAt: IsoTime,
});
const Route = DecisionBase.extend({
  targetOutcomeId: Id,
  activityId: Id.optional(),
  criterionIds: Id.array().max(32),
});
export const ProgressionDecision = z.discriminatedUnion("route", [
  Route.extend({ route: z.literal("advance") }).strict(),
  Route.extend({ route: z.literal("bridge") }).strict(),
  Route.extend({ route: z.literal("practice") }).strict(),
  Route.extend({
    route: z.literal("pending"),
    pendingReason: z.enum([
      "no-reviewed-activity",
      "no-time",
      "review-required",
    ]),
  }).strict(),
  DecisionBase.extend({ route: z.literal("complete") }).strict(),
]);
export type ProgressionDecision = z.infer<typeof ProgressionDecision>;

export const ProgressionApplyRequest = z
  .object({ expectedRevision: z.number().int().positive() })
  .strict();
export type ProgressionApplyRequest = z.infer<typeof ProgressionApplyRequest>;
export const ProgressionApplyReceipt = z.discriminatedUnion("status", [
  z
    .object({
      status: z.literal("applied"),
      curriculumRevision: z.number().int().positive(),
      decisionId: Id,
    })
    .strict(),
  z
    .object({
      status: z.literal("stale"),
      curriculumRevision: z.number().int().positive(),
    })
    .strict(),
]);
export type ProgressionApplyReceipt = z.infer<typeof ProgressionApplyReceipt>;

/** Append-only pointer to the next recommended reviewed session. This is not a
 * curriculum revision, completed session, or knowledge mastery assertion. */
export const ProgressionSelection = z
  .object({
    ownerId: Id,
    curriculumId: Id,
    curriculumRevision: z.number().int().positive(),
    decisionId: Id,
    selectionVersion: z.number().int().positive(),
    targetOutcomeId: Id,
    activityId: Id,
    selectedAt: IsoTime,
  })
  .strict();
export type ProgressionSelection = z.infer<typeof ProgressionSelection>;
