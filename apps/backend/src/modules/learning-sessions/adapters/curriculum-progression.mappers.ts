import { createHash } from "node:crypto";
import type {
  CurriculumRevision,
  CurriculumStudyDay,
  CurriculumDayBinding,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import type { LessonDraft } from "@baymax/contracts/learning-sessions/lesson-draft";
import type {
  ProgressionOutcome,
  EligibleCurriculumActivity,
} from "@baymax/contracts/learning-sessions/progression";
import type { Depth } from "@baymax/contracts/user-preference-engine/preferences";
import type { z } from "zod";
type LearnerDepth = z.infer<typeof Depth>;
import { bindApprovedExercise } from "@baymax/learning-session-engine/free-response-policy";

const key = (prefix: string, value: unknown) =>
  prefix +
  "-" +
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 40);
export const dayOutcomeId = (ordinal: number) => "day-" + String(ordinal);

export function scopedDayOutcome(
  day: CurriculumStudyDay,
  binding: CurriculumDayBinding | undefined,
  depth: LearnerDepth,
  previousOrdinal?: number,
): ProgressionOutcome {
  const level = binding?.objective.learnerDepth;
  const assessedLevel = level && level !== "unknown" ? level : depth;
  const meaningRevision = key("day-meaning", [
    day.promise,
    day.completionCriterion,
    day.concepts,
    assessedLevel,
  ]);
  const rawCriteria = binding
    ? binding.objective.facets
        .filter((facet) => binding.objective.sessionFacetIds.includes(facet.id))
        .flatMap((facet) =>
          facet.criteria.map((criterion) => ({
            id: criterion.id,
            description: criterion.requirement,
          })),
        )
    : [
        {
          id: key("unbound-day", [meaningRevision]),
          description: day.completionCriterion,
        },
      ];
  const criteria = rawCriteria.map((criterion) => ({
    id: criterion.id,
    meaningRevision: key("criterion-meaning", [
      meaningRevision,
      criterion.description,
    ]),
    // This is a scoped first-week formative completion policy. No shared
    // mastery or transfer can be inferred, and later recall is evaluated separately.
    requiredEvidence: "formative" as const,
  }));
  return {
    id: dayOutcomeId(day.ordinal),
    meaningRevision,
    rubricRevision: key("day-rubric", [
      meaningRevision,
      criteria.map((c) => [c.id, c.meaningRevision, c.requiredEvidence]),
    ]),
    level: assessedLevel,
    prerequisites:
      previousOrdinal === undefined ? [] : [dayOutcomeId(previousOrdinal)],
    criteria,
  };
}

export function approvedDayExercise(input: {
  ownerId: string;
  revision: CurriculumRevision;
  binding: CurriculumDayBinding;
  lesson: LessonDraft;
  outcome: ProgressionOutcome;
}) {
  const { ownerId, revision, binding, lesson, outcome } = input;
  const { session, check } = lesson;
  if (
    session.curriculumId !== revision.curriculumId ||
    session.curriculumRevision !== String(revision.revision) ||
    session.ordinal !== binding.ordinal ||
    session.objectiveId !== binding.objective.objectiveId ||
    session.objectiveRevision !== binding.objective.planVersion ||
    session.criteria.length !== outcome.criteria.length ||
    check.criterionIds.length !== outcome.criteria.length
  )
    return undefined;
  const criteria = outcome.criteria.flatMap((criterion) => {
    const matching = session.criteria.find(
      (candidate) => candidate.id === criterion.id,
    );
    if (!matching || !check.criterionIds.includes(criterion.id)) return [];
    const exact = binding.objective.facets
      .filter((facet) => binding.objective.sessionFacetIds.includes(facet.id))
      .flatMap((facet) => facet.criteria)
      .find((candidate) => candidate.id === criterion.id);
    if (!exact || exact.requirement !== matching.description) return [];
    return [
      {
        id: criterion.id,
        meaningRevision: criterion.meaningRevision,
        description: matching.description,
      },
    ];
  });
  if (criteria.length !== outcome.criteria.length) return undefined;
  return bindApprovedExercise({
    ownerId,
    curriculumId: revision.curriculumId,
    curriculumRevision: revision.revision,
    outcomeId: outcome.id,
    meaningRevision: outcome.meaningRevision,
    outcomeRubricRevision: outcome.rubricRevision,
    lessonRevision: lesson.revision,
    sessionId: key("curriculum-session", [
      ownerId,
      revision.curriculumId,
      revision.revision,
      binding.ordinal,
      lesson.revision,
    ]),
    taskVariantId: lesson.revision,
    kind: "formative",
    taskNovelty: "unknown",
    materiallyDifferent: false,
    // The current rich candidate exposes no in-app hints before submission.
    // External assistance is not observable; this cannot prove unaided transfer.
    hintCount: 0,
    criteria,
    prompt: check.prompt,
    referenceAnswer: check.answer,
    gradingRubric: check.gradingRubric,
  });
}

export function eligibleDayActivity(
  lesson: LessonDraft,
  exercise: NonNullable<ReturnType<typeof approvedDayExercise>>,
): EligibleCurriculumActivity {
  return {
    id: lesson.revision,
    outcomeId: exercise.outcomeId,
    lessonRevision: lesson.revision,
    variantFingerprint: exercise.variantFingerprint,
    kind: "study",
    minutes: lesson.session.minutes,
    criterionIds: exercise.criteria.map((criterion) => criterion.id),
  };
}
