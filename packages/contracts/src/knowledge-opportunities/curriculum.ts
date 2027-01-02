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
/** Explicit owner-selected environment/workload. A model may never create this authority. */
export const LearningEnvironmentSelection = z
  .object({
    tool: text(160),
    runtime: text(160),
    artifactId: text(300),
    artifactVersion: text(160).optional(),
    constraints: text(300).array().max(12),
    setup: z.discriminatedUnion("status", [
      z.object({ status: z.literal("planned") }).strict(),
      z
        .object({
          status: z.literal("observed-ready"),
          observation: text(500),
          observedAt: IsoTime,
        })
        .strict(),
      z
        .object({
          status: z.literal("observed-blocked"),
          observation: text(500),
          observedAt: IsoTime,
        })
        .strict(),
    ]),
    learnerConsent: z.literal(true),
  })
  .strict();
export type LearningEnvironmentSelection = z.infer<
  typeof LearningEnvironmentSelection
>;
export const LearningEnvironmentBinding = z
  .object({
    id: Id,
    revisionId: Id,
    policyVersion: z.literal("learning-environment-v1"),
    authority: z.literal("owner-reported"),
    selection: LearningEnvironmentSelection,
    selectedAt: IsoTime,
  })
  .strict();
export type LearningEnvironmentBinding = z.infer<
  typeof LearningEnvironmentBinding
>;
export const CurriculumBindEnvironment = z
  .object({
    expectedRevision: revisionNumber.positive(),
    idempotencyKey: Id,
    /** Explicit null clears the selection, not an automatic replacement. */
    selection: LearningEnvironmentSelection.nullable(),
    learnerConsent: z.literal(true),
  })
  .strict();
export type CurriculumBindEnvironment = z.infer<
  typeof CurriculumBindEnvironment
>;

export const CurriculumRequest = z
  .object({
    goal: text(1500),
    ...pace,
    projectPreference: text(1000).optional(),
    modelConsent: z.literal(true),
    /** Omission on edit retains a prior confirmed selection; explicit null clears it. */
    learningEnvironment: LearningEnvironmentSelection.nullable().optional(),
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
export const CurriculumLearningUnit = z
  .object({
    id: Id,
    kind: z.enum(["concept", "review", "practice", "check"]),
    title: text(160),
    minutes: z.number().int().min(5).max(45),
    purpose: text(250),
    outcomeIds: Id.array().min(1).max(7),
    criterion: z.object({ id: Id, description: text(250) }).strict(),
    prerequisiteUnitIds: Id.array().max(8),
    successCondition: text(250),
  })
  .strict();
export type CurriculumLearningUnit = z.infer<typeof CurriculumLearningUnit>;

export const CurriculumStudyDay = z
  .object({
    day: z.number().int().min(1).max(7),
    ordinal: z.number().int().positive(),
    outcomeIds: Id.array().min(1).max(7),
    concepts: text(160).array().min(1).max(2),
    promise: text(500),
    completionCriterion: text(500),
    /** v3 unit breakdown. Historical v1/v2 day promises retain their original activity list. */
    learningUnits: CurriculumLearningUnit.array().min(3).max(6).optional(),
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

/** Units are the canonical time allocation; activities are the legacy view. */
export function learningUnitActivities(
  units: readonly CurriculumLearningUnit[],
) {
  return units.map(({ kind, title, minutes }) => ({ kind, title, minutes }));
}

/** Shared structural gate used before a model proposal may become v3 authority. */
export function curriculumUnitPlanIssues(
  days: readonly CurriculumStudyDay[],
  minutesPerDay: number,
  requireUnits: boolean,
): string[] {
  const issues: string[] = [];
  const earlier = new Set<string>();
  const criterionIds = new Set<string>();
  const criterionDescriptions = new Set<string>();
  for (const day of days) {
    const units = day.learningUnits;
    const prefix = `Day ${day.day}: `;
    if (!units) {
      if (requireUnits)
        issues.push(prefix + "learningUnits are required in v3");
      continue;
    }
    if (units.reduce((sum, u) => sum + u.minutes, 0) !== minutesPerDay)
      issues.push(prefix + `unit minutes must sum to exactly ${minutesPerDay}`);
    if (
      minutesPerDay >= 90 &&
      units.some((u) => u.minutes < 25 || u.minutes > 45)
    )
      issues.push(prefix + "each long-day unit must be 25–45 minutes");
    if (
      JSON.stringify(learningUnitActivities(units)) !==
      JSON.stringify(day.activities)
    )
      issues.push(
        prefix +
          "activities must be the exact ordered projection of learningUnits",
      );
    if (
      !units.some((u) => u.kind === "concept" || u.kind === "review") ||
      !units.some((u) => u.kind === "practice") ||
      !units.some((u) => u.kind === "check")
    )
      issues.push(prefix + "units require concept/review, practice, and check");
    if (units.at(-1)?.kind !== "check")
      issues.push(prefix + "final unit must be the cumulative transfer check");
    const covered = new Set<string>();
    const earlierToday = new Set<string>();
    for (const unit of units) {
      const item = prefix + `unit ${unit.id}: `;
      if (earlier.has(unit.id))
        issues.push(item + "unit IDs must be unique across the week");
      if (criterionIds.has(unit.criterion.id))
        issues.push(item + "criterion IDs must be unique across the week");
      const normalized = unit.criterion.description
        .trim()
        .toLocaleLowerCase()
        .replace(/\s+/g, " ");
      if (criterionDescriptions.has(normalized))
        issues.push(
          item +
            "criterion must be a distinct observable component, not copied across units",
        );
      if (
        new Set(unit.outcomeIds).size !== unit.outcomeIds.length ||
        unit.outcomeIds.some((id) => !day.outcomeIds.includes(id))
      )
        issues.push(
          item +
            "outcome IDs must be a unique subset of this day’s outcome IDs",
        );
      for (const id of unit.outcomeIds) covered.add(id);
      if (
        new Set(unit.prerequisiteUnitIds).size !==
          unit.prerequisiteUnitIds.length ||
        unit.prerequisiteUnitIds.some((id) => !earlierToday.has(id))
      )
        issues.push(
          item +
            "prerequisites must refer to distinct earlier units within this day, never self/future/missing",
        );
      if (earlierToday.size && !unit.prerequisiteUnitIds.length)
        issues.push(item + "name at least one earlier prerequisite unit");
      earlier.add(unit.id);
      earlierToday.add(unit.id);
      criterionIds.add(unit.criterion.id);
      criterionDescriptions.add(normalized);
    }
    const missing = day.outcomeIds.filter((id) => !covered.has(id));
    if (missing.length)
      issues.push(
        prefix +
          "unit outcomes do not cover exact day outcome IDs: " +
          missing.join(", "),
      );
  }
  return issues;
}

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
  learningEnvironment: LearningEnvironmentBinding.optional(),
  review: CurriculumReview.optional(),
  reviewHistory: CurriculumReview.array().max(3).optional(),
  id: Id,
  curriculumId: Id,
  expectedRevision: revisionNumber,
  request: CurriculumRequest,
  profileVersion: revisionNumber,
  policyVersion: Id,
  createdAt: IsoTime,
}).superRefine((draft, ctx) => {
  if (draft.request.learningEnvironment) {
    if (
      !draft.learningEnvironment ||
      JSON.stringify(draft.learningEnvironment.selection) !==
        JSON.stringify(draft.request.learningEnvironment)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "The immutable environment binding must match the explicitly selected environment",
      });
  } else if (draft.learningEnvironment)
    ctx.addIssue({
      code: "custom",
      message: "Environment binding requires explicit owner selection",
    });
  if (draft.policyVersion !== "curriculum-planner-v3") return;
  for (const message of curriculumUnitPlanIssues(
    draft.studyDays,
    draft.request.minutesPerDay,
    true,
  ))
    ctx.addIssue({ code: "custom", message });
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
