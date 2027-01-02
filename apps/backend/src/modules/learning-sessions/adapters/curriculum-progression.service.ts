import { Clock, Effect, Layer } from "effect";
import { Curricula } from "@baymax/knowledge-opportunity-engine/curriculum-service";
import { LearnerReader } from "@baymax/knowledge-opportunity-engine/learner-context";
import { KnowledgeStore } from "@baymax/knowledge-opportunity-engine/ports";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { InstructionalDrafts } from "@baymax/learning-session-engine/drafts";
import { FreeResponseAuthority } from "@baymax/learning-session-engine/free-response-authority";
import {
  CurriculumProgressionAuthority,
  CurriculumProgressionStore,
} from "@baymax/learning-session-engine/progression-authority";
import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { ProgressionInput } from "@baymax/contracts/learning-sessions/progression";
import {
  approvedDayExercise,
  approvedUnitExercise,
  eligibleUnitActivity,
  dayOutcomeId,
  eligibleDayActivity,
  scopedDayOutcome,
} from "./curriculum-progression.mappers.ts";

const failure = (cause: unknown) =>
  new LearningSessionError({
    kind:
      cause instanceof OpportunityError && cause.kind === "NotFound"
        ? "NotFound"
        : cause instanceof OpportunityError && cause.kind === "StorageFailure"
          ? "StorageFailure"
          : "Conflict",
    message: "Current curriculum or learner context unavailable",
    cause,
  });
const storageFailure = (cause: unknown) =>
  cause instanceof LearningSessionError
    ? cause
    : new LearningSessionError({
        kind: "StorageFailure",
        message: "Could not read owner-scoped curriculum evidence",
        cause,
      });
const common = Effect.gen(function* () {
  const curricula = yield* Curricula,
    drafts = yield* InstructionalDrafts,
    reader = yield* LearnerReader,
    knowledge = yield* KnowledgeStore;
  const read = (ownerId: string, curriculumId: string) =>
    Effect.gen(function* () {
      const revision = yield* curricula
        .read(ownerId, curriculumId)
        .pipe(Effect.mapError(failure));
      const context = yield* reader
        .read(ownerId)
        .pipe(Effect.mapError(failure));
      const days = [...revision.draft.studyDays].sort(
        (a, b) => a.ordinal - b.ordinal,
      );
      const bindings = yield* Effect.tryPromise({
        try: () =>
          Promise.all(
            days.map((day) =>
              knowledge.curriculumDayBinding(
                ownerId,
                curriculumId,
                revision.revision,
                day.ordinal,
              ),
            ),
          ),
        catch: storageFailure,
      });
      const depth = context.effective.content.depth?.value ?? "intermediate";
      const outcomes = days.map((day, index) =>
        scopedDayOutcome(
          day,
          bindings[index],
          depth,
          days[index - 1]?.ordinal,
          revision,
        ),
      );
      return { revision, context, days, bindings, outcomes };
    });
  const exercise = (
    ownerId: string,
    scope: Effect.Effect.Success<ReturnType<typeof read>>,
    lesson: NonNullable<
      Effect.Effect.Success<ReturnType<typeof drafts.approved>>
    >,
  ) => {
    const index = scope.days.findIndex(
      (day) => day.ordinal === lesson.session.ordinal,
    );
    const binding = scope.bindings[index],
      outcome = scope.outcomes[index],
      day = scope.days[index];
    if (!binding || !outcome || !day) return undefined;
    if (day.learningUnits)
      return approvedUnitExercise({
        ownerId,
        revision: scope.revision,
        day,
        binding,
        lesson,
        outcome,
      });
    return approvedDayExercise({
      ownerId,
      revision: scope.revision,
      binding,
      lesson,
      outcome,
    });
  };
  return { read, exercise, drafts };
});

export const curriculumFreeResponseAuthorityLayer = Layer.effect(
  FreeResponseAuthority,
  Effect.map(common, ({ read, exercise, drafts }) => ({
    approvedExercise: (ownerId, curriculumId, lessonRevision, unitId) =>
      Effect.gen(function* () {
        const scope = yield* read(ownerId, curriculumId);
        const lesson = yield* unitId
          ? drafts.approvedUnitForRevision(
              ownerId,
              curriculumId,
              unitId,
              lessonRevision,
            )
          : drafts.approvedForRevision(ownerId, curriculumId, lessonRevision);
        if (!lesson || lesson.revision !== lessonRevision) return undefined;
        return exercise(ownerId, scope, lesson);
      }),
  })),
);

export const curriculumProgressionAuthorityLayer = Layer.effect(
  CurriculumProgressionAuthority,
  Effect.gen(function* () {
    const { read, exercise, drafts } = yield* common;
    const store = yield* CurriculumProgressionStore;
    return {
      snapshot: (ownerId, curriculumId, at) =>
        Effect.gen(function* () {
          const scope = yield* read(ownerId, curriculumId);
          const { revision, context, outcomes } = scope;
          const approved = yield* drafts.approvedForCurriculum(
            ownerId,
            curriculumId,
          );
          const units = yield* drafts.approvedUnitsForCurriculum(
            ownerId,
            curriculumId,
          );
          const eligibleActivities = [...approved, ...units].flatMap(
            (lesson) => {
              const valid = exercise(ownerId, scope, lesson);
              const day = scope.days.find(
                (day) => day.ordinal === lesson.session.ordinal,
              );
              return valid && day
                ? [
                    day.learningUnits
                      ? eligibleUnitActivity(day, lesson, valid)
                      : eligibleDayActivity(lesson, valid),
                  ]
                : [];
            },
          );
          const stored = yield* Effect.tryPromise({
            try: () =>
              Promise.all([
                store.attempts(ownerId, curriculumId),
                store.selection(ownerId, curriculumId, revision.revision),
              ]),
            catch: storageFailure,
          });
          const [attempts, selection] = stored;
          const active =
            selection?.targetOutcomeId ??
            dayOutcomeId(revision.binding.ordinal);
          const activeLesson = selection
            ? eligibleActivities.find(
                (item) => item.id === selection.activityId,
              )
            : eligibleActivities.find((item) => item.outcomeId === active);
          return ProgressionInput.parse({
            snapshot: {
              ownerId,
              curriculumId,
              curriculumRevision: revision.revision,
              currentOutcomeId: active,
              ...(activeLesson
                ? { currentLessonRevision: activeLesson.lessonRevision }
                : {}),
              selectionVersion: selection?.selectionVersion ?? 0,
              remainingMinutes: Math.min(
                revision.draft.request.minutesPerDay,
                context.effective.learningBudgetMinutes ??
                  revision.draft.request.minutesPerDay,
              ),
              outcomes,
              eligibleActivities,
            },
            attempts,
            // Never carry old evidence implicitly. Future equivalent-revision
            // mappings require an explicit accepted semantic review.
            acceptedCarry: [],
            now: at,
          });
        }),
      apply: (ownerId, decision, expectedRevision) =>
        Effect.gen(function* () {
          if (decision.ownerId !== ownerId)
            return yield* Effect.fail(
              new LearningSessionError({
                kind: "Conflict",
                message: "Progression owner mismatch",
              }),
            );
          const at = yield* Effect.map(Clock.currentTimeMillis, (ms) =>
            new Date(ms).toISOString(),
          );
          // Store locks the immutable curriculum pointer and compares expected
          // revision, selection version and the latest reviewed evidence IDs.
          return yield* Effect.tryPromise({
            try: () => store.applySelection(decision, expectedRevision, at),
            catch: storageFailure,
          });
        }),
    };
  }),
);
