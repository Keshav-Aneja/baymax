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
import {
  scopedCriterionDescription,
  unitSessionBinding,
} from "./curriculum-experience.mappers.ts";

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
  revision?: CurriculumRevision,
): ProgressionOutcome {
  const level = binding?.objective.learnerDepth;
  const assessedLevel = level && level !== "unknown" ? level : depth;
  const meaningRevision = key("day-meaning", [
    day.promise,
    day.completionCriterion,
    day.concepts,
    assessedLevel,
    ...(day.learningUnits ? [day.learningUnits] : []),
  ]);
  const rawCriteria = binding
    ? binding.objective.facets
        .filter((facet) => binding.objective.sessionFacetIds.includes(facet.id))
        .flatMap((facet) =>
          facet.criteria.map((criterion) => ({
            id: criterion.id,
            description: scopedCriterionDescription(criterion),
          })),
        )
    : [
        {
          id: key("unbound-day", [meaningRevision]),
          description: day.completionCriterion,
        },
      ];
  const criteria = day.learningUnits
    ? day.learningUnits.map((unit) => {
        const session =
          binding && revision
            ? unitSessionBinding(revision, day, binding.objective, unit)
            : undefined;
        return {
          id: unit.criterion.id,
          meaningRevision: key("unit-criterion-meaning", [
            meaningRevision,
            unit,
          ]),
          requiredEvidence: "formative" as const,
          unitId: unit.id,
          ...(session?.unitRevision
            ? { unitRevision: session.unitRevision }
            : {}),
        };
      })
    : rawCriteria.map((criterion) => ({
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
      criteria.map((c) => [
        c.id,
        c.meaningRevision,
        c.requiredEvidence,
        ...("unitRevision" in c ? [c.unitRevision] : []),
      ]),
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
    session.unitId !== undefined ||
    outcome.criteria.some((criterion) => criterion.unitId !== undefined) ||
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
    if (!exact || scopedCriterionDescription(exact) !== matching.description)
      return [];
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

/** A compact unit assessment uses only its own exact criterion. The day-wide
 * outcome is satisfied by the aggregation of separately reviewed unit answers,
 * never by unit approval, a whole-day legacy artifact, or a claimed transfer. */
export function approvedUnitExercise(input: {
  ownerId: string;
  revision: CurriculumRevision;
  day: CurriculumStudyDay;
  binding: CurriculumDayBinding;
  lesson: LessonDraft;
  outcome: ProgressionOutcome;
}) {
  const { ownerId, revision, day, binding, lesson, outcome } = input;
  const unit = day.learningUnits?.find(
    (candidate) => candidate.id === lesson.session.unitId,
  );
  if (!unit) return undefined;
  const expected = unitSessionBinding(revision, day, binding.objective, unit);
  const criterion = outcome.criteria.find(
    (candidate) => candidate.id === unit.criterion.id,
  );
  const { session, check } = lesson;
  const instructionCriterion = session.criteria[0];
  if (
    !criterion ||
    !instructionCriterion ||
    !expected.unitRevision ||
    criterion.unitId !== unit.id ||
    criterion.unitRevision !== expected.unitRevision ||
    JSON.stringify(session) !== JSON.stringify(expected) ||
    session.criteria.length !== 1 ||
    check.criterionIds.length !== 1 ||
    check.criterionIds[0] !== criterion.id
  )
    return undefined;
  return bindApprovedExercise({
    ownerId,
    curriculumId: revision.curriculumId,
    curriculumRevision: revision.revision,
    outcomeId: outcome.id,
    meaningRevision: outcome.meaningRevision,
    outcomeRubricRevision: outcome.rubricRevision,
    lessonRevision: lesson.revision,
    unitId: unit.id,
    unitRevision: expected.unitRevision,
    sessionId: key("curriculum-unit-session", [
      ownerId,
      revision.curriculumId,
      revision.revision,
      unit.id,
      expected.unitRevision,
      lesson.revision,
    ]),
    taskVariantId: lesson.revision,
    kind: "formative",
    taskNovelty: "unknown",
    materiallyDifferent: false,
    hintCount: 0,
    criteria: [
      {
        id: criterion.id,
        meaningRevision: criterion.meaningRevision,
        description: instructionCriterion.description,
      },
    ],
    prompt: check.prompt,
    referenceAnswer: check.answer,
    gradingRubric: check.gradingRubric,
  });
}
export function eligibleUnitActivity(
  day: CurriculumStudyDay,
  lesson: LessonDraft,
  exercise: NonNullable<ReturnType<typeof approvedUnitExercise>>,
): EligibleCurriculumActivity {
  const { session } = lesson;
  return {
    ...eligibleDayActivity(lesson, exercise),
    kind:
      session.unitKind === "review"
        ? "review"
        : session.unitKind === "practice" || session.unitKind === "check"
          ? "practice"
          : "study",
    unitId: exercise.unitId,
    unitRevision: exercise.unitRevision,
    unitOrdinal: session.unitOrdinal,
    prerequisiteCriterionIds: (session.prerequisiteUnitIds ?? []).flatMap(
      (id) =>
        day.learningUnits?.find((unit) => unit.id === id)?.criterion.id ?? [],
    ),
  };
}
