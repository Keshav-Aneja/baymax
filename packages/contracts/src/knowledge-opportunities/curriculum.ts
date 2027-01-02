import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { ObjectivePlan } from "./objectives";

const text = (max: number) => z.string().trim().min(1).max(max);
const revisionNumber = z.number().int().nonnegative();
const pace = {
  weeks: z.number().int().min(1).max(52),
  studyDays: z.number().int().min(1).max(7),
  minutesPerDay: z.number().int().min(15).max(180),
};
const priority = z.enum(["required", "optional"]);
export const CurriculumRequest = z
  .object({
    goal: text(1500),
    ...pace,
    projectPreference: text(1000).optional(),
    modelConsent: z.literal(true),
    curriculumId: Id.optional(),
    expectedRevision: revisionNumber.optional(),
  })
  .strict()
  .refine(
    (r) =>
      (r.curriculumId === undefined && r.expectedRevision === undefined) ||
      (r.curriculumId !== undefined && r.expectedRevision !== undefined),
    "Editing requires the curriculum ID and expected revision",
  );
export type CurriculumRequest = z.infer<typeof CurriculumRequest>;

export const CurriculumOutcome = z
  .object({
    id: Id,
    title: text(160),
    completionCriterion: text(700),
    priority,
    prerequisiteIds: Id.array().max(15),
    estimatedMinutes: z.number().int().positive().max(1260),
  })
  .strict();
export type CurriculumOutcome = z.infer<typeof CurriculumOutcome>;

export const CurriculumMilestone = z
  .object({
    week: z.number().int().min(1).max(52),
    title: text(160),
    artifact: text(500),
    outcomes: CurriculumOutcome.array().min(1).max(7),
  })
  .strict();
export const CurriculumStudyDay = z
  .object({
    day: z.number().int().min(1).max(7),
    ordinal: z.number().int().positive(),
    outcomeIds: Id.array().min(1).max(7),
    concepts: text(160).array().min(1).max(2),
    promise: text(500),
    completionCriterion: text(500),
    activities: z
      .object({
        kind: z.enum(["concept", "review", "practice", "check"]),
        title: text(400),
        minutes: z.number().int().positive().max(180),
      })
      .strict()
      .array()
      .min(3)
      .max(6),
  })
  .strict();
export type CurriculumStudyDay = z.infer<typeof CurriculumStudyDay>;
export const CurriculumBacklogItem = z
  .object({ title: text(160), reason: text(500), priority })
  .strict();
export const CurriculumOutline = z
  .object({
    finishLine: text(500),
    assumptions: text(300).array().max(20),
    milestones: CurriculumMilestone.array().min(1).max(52),
    studyDays: CurriculumStudyDay.array().min(1).max(7),
    backlog: CurriculumBacklogItem.array().max(30),
  })
  .strict();
export type CurriculumOutline = z.infer<typeof CurriculumOutline>;
const clarification = z
  .object({
    kind: z.literal("clarification"),
    questions: text(300).array().min(1).max(5),
  })
  .strict();
const capacityConflict = z
  .object({
    kind: z.literal("capacity-conflict"),
    reason: text(500),
    alternatives: z
      .object({ finishLine: text(500), ...pace })
      .strict()
      .array()
      .min(1)
      .max(4),
    backlog: CurriculumBacklogItem.array().min(1).max(30),
  })
  .strict();
export const StructuredCurriculumProposal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), outline: CurriculumOutline }).strict(),
  clarification,
  capacityConflict,
]);
export type StructuredCurriculumProposal = z.infer<
  typeof StructuredCurriculumProposal
>;
export const CurriculumReview = z
  .object({
    useful: z.boolean(),
    score: z.number().int().min(1).max(10),
    summary: text(1600),
    strengths: text(500).array().max(10),
    issues: z
      .object({
        severity: z.enum(["critical", "major", "minor"]),
        area: z.enum([
          "scope",
          "prerequisites",
          "sequence",
          "teaching",
          "practice",
          "assessment",
          "pace",
          "personalization",
        ]),
        concern: text(700),
        repair: text(700),
      })
      .strict()
      .array()
      .max(12),
  })
  .strict();
export type CurriculumReview = z.infer<typeof CurriculumReview>;
// The subject expert supplies planning advice from model knowledge. These
// proposals are neither research observations nor verified evidence.
const uniqueIds = Id.array()
  .max(8)
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate concept ID");
export const SubjectExpertSuggestion = z
  .object({
    authority: z.literal("advisory-only"),
    recommendedFocus: text(600),
    concepts: z
      .object({
        id: Id,
        title: text(160),
        horizon: z.enum(["current-window", "later"]),
        prerequisiteIds: uniqueIds,
        rationale: text(400),
        observableCapability: text(400),
      })
      .strict()
      .array()
      .min(1)
      .max(16),
    misconceptions: z
      .object({
        conceptId: Id,
        misconception: text(400),
        teachingCheck: text(400),
      })
      .strict()
      .array()
      .max(8),
    experiments: z
      .object({
        conceptIds: uniqueIds.refine(
          (ids) => ids.length > 0,
          "At least one concept is required",
        ),
        title: text(160),
        task: text(500),
        expectedObservation: text(400),
        minutes: z.number().int().min(10).max(180),
      })
      .strict()
      .array()
      .max(8),
    researchLeads: z
      .object({
        authority: z.literal("unverified-lead"),
        sourceKind: z.enum([
          "official-docs",
          "engineering-blog",
          "repository",
          "course",
          "paper",
          "practitioner-discussion",
        ]),
        query: text(250),
        rationale: text(300),
      })
      .strict()
      .array()
      .max(8),
  })
  .strict()
  .superRefine((value, ctx) => {
    const known = new Map<string, "current-window" | "later">();
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    for (const concept of value.concepts) {
      if (known.has(concept.id))
        issue("Subject expert concept IDs must be unique");
      for (const id of concept.prerequisiteIds) {
        const earlier = known.get(id);
        if (!earlier)
          issue(
            "Subject expert prerequisites must reference an earlier concept",
          );
        if (concept.horizon === "current-window" && earlier === "later")
          issue("Current-window concept depends on deferred work");
      }
      known.set(concept.id, concept.horizon);
    }
    if (!value.concepts.some((c) => c.horizon === "current-window"))
      issue("Subject expert must suggest a current-window concept");
    if (
      value.misconceptions.some((m) => !known.has(m.conceptId)) ||
      value.experiments.some((e) => e.conceptIds.some((id) => !known.has(id)))
    )
      issue(
        "Subject expert checks and experiments must reference proposed concepts",
      );
  });
export type SubjectExpertSuggestion = z.infer<typeof SubjectExpertSuggestion>;

export const CurriculumDraft = CurriculumOutline.extend({
  subjectExpert: SubjectExpertSuggestion.optional(),
  review: CurriculumReview.optional(),
  reviewHistory: CurriculumReview.array().max(3).optional(),
  id: Id,
  curriculumId: Id,
  expectedRevision: revisionNumber,
  request: CurriculumRequest,
  profileVersion: revisionNumber,
  policyVersion: Id,
  createdAt: IsoTime,
});
export type CurriculumDraft = z.infer<typeof CurriculumDraft>;
export const CurriculumProposal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), draft: CurriculumDraft }).strict(),
  clarification,
  capacityConflict,
]);
export type CurriculumProposal = z.infer<typeof CurriculumProposal>;
export const CurriculumConfirmation = z
  .object({
    draftId: Id,
    expectedRevision: revisionNumber,
    idempotencyKey: Id,
  })
  .strict();
export type CurriculumConfirmation = z.infer<typeof CurriculumConfirmation>;
export const CurriculumDayBinding = z
  .object({
    day: z.number().int().min(1).max(7),
    ordinal: z.number().int().positive(),
    learningPlanId: Id,
    intentId: Id,
    objective: ObjectivePlan,
  })
  .strict();
export type CurriculumDayBinding = z.infer<typeof CurriculumDayBinding>;
export const CurriculumBindDay = z
  .object({
    expectedRevision: revisionNumber.positive(),
    ordinal: z.number().int().min(1).max(7),
  })
  .strict();
export const CurriculumRevision = z
  .object({
    curriculumId: Id,
    revision: revisionNumber.positive(),
    draft: CurriculumDraft,
    confirmedAt: IsoTime,
    binding: CurriculumDayBinding,
  })
  .strict();
export type CurriculumRevision = z.infer<typeof CurriculumRevision>;
