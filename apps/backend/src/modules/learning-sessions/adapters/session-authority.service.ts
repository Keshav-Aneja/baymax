import { ResearchError } from "@baymax/research-curation-engine/errors";
import { Effect, Layer } from "effect";
import {
  SessionAuthority,
  type ValidatedUnit,
} from "@baymax/learning-session-engine/authority";
import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { Materials } from "@baymax/learning-session-engine/services";
import { LessonHandoffGate } from "@baymax/research-curation-engine/services";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { unitIdentity } from "@baymax/research-curation-engine/policies/reviewed-unit";
import { publicQuestion } from "./session.mappers.ts";
import type { LessonHandoff } from "@baymax/contracts/research-curation";
import { bindReviewedMaterials } from "./material-binding.mappers.ts";
const failure = (message: string, cause?: unknown) =>
  new LearningSessionError({
    kind:
      cause instanceof ResearchError && cause.kind !== "StorageFailure"
        ? "Conflict"
        : "StorageFailure",
    message,
    cause,
  });
export const sessionAuthorityLayer = Layer.effect(
  SessionAuthority,
  Effect.gen(function* () {
    const store = yield* ResearchStore,
      gate = yield* LessonHandoffGate,
      materials = yield* Materials;
    const read = (ownerId: string, runId: string) =>
      Effect.gen(function* () {
        const handoff = yield* gate
          .validate(ownerId, runId)
          .pipe(
            Effect.mapError((cause) =>
              failure("Current lesson validation failed", cause),
            ),
          );
        if (handoff.status === "blocked")
          return {
            units: [] as ValidatedUnit[],
            blocked: [handoff] as LessonHandoff[],
          };
        const artifacts = yield* Effect.tryPromise({
          try: async () => {
            const run = await store.findRun(ownerId, runId),
              plan = await store.runObjective(ownerId, runId);
            const primary = await store.evidenceBundle(ownerId, runId),
              gaps = await store.gapReport(ownerId, runId);
            return {
              run,
              plan,
              bundles: [
                ...(primary ? [primary] : []),
                ...(gaps?.gaps.flatMap((g) =>
                  g.followup
                    ? [
                        g.status === "resolved"
                          ? g.followup
                          : { ...g.followup, atoms: [] },
                      ]
                    : [],
                ) ?? []),
              ],
            };
          },
          catch: (cause) =>
            failure("Could not resolve current learner unit", cause),
        });
        if (!artifacts.run || !artifacts.plan)
          return {
            units: [] as ValidatedUnit[],
            blocked: [] as LessonHandoff[],
          };
        const views = yield* materials.approvedForPlan(
          ownerId,
          artifacts.plan.planVersion,
        );
        const bindings = bindReviewedMaterials(
          ownerId,
          runId,
          artifacts.plan,
          artifacts.bundles,
          views,
        );
        const units: ValidatedUnit[] = handoff.units.flatMap((u) => {
          const binding = bindings.find(
            (b) =>
              unitIdentity(b.material) === u.id &&
              b.material.contentRevision === u.contentRevision,
          );
          if (!binding || !artifacts.run || !artifacts.plan) return [];
          return [
            {
              runId,
              unitId: u.id,
              profileVersion: artifacts.plan.profileVersion,
              remainingFacetIds: handoff.parentRemainder.facetIds,
              contentRevision: u.contentRevision,
              outcome: binding.material.outcome,
              scope: handoff.status,
              omissions: handoff.gaps,
              minutes: u.minutes,
              material: binding.view.stored,
              blocks: binding.blocks,
              question: publicQuestion(binding.view.inspection.question),
              criterionIds: binding.view.stored.material.criterionIds,
              createdAt: artifacts.run.createdAt,
              goalTopicIds: artifacts.run.opportunity.topicIds,
              origin: artifacts.run.opportunity.origin,
            },
          ];
        });
        return { units, blocked: [] as LessonHandoff[] };
      });
    return {
      available: (ownerId: string) =>
        Effect.gen(function* () {
          const runs = yield* Effect.tryPromise({
            try: () => store.runs(ownerId),
            catch: (cause) =>
              failure("Could not list current research opportunities", cause),
          });
          const candidates = runs
            .filter((r) =>
              ["completed", "blocked", "deferred", "budget_exhausted"].includes(
                r.status,
              ),
            )
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 50);
          const viewed = yield* Effect.forEach(
            candidates,
            (r) => read(ownerId, r.id).pipe(Effect.either),
            { concurrency: 2 },
          );
          const unavailable = viewed.find(
            (v) => v._tag === "Left" && v.left.kind === "StorageFailure",
          );
          if (unavailable?._tag === "Left")
            return yield* Effect.fail(unavailable.left);
          return {
            units: viewed.flatMap((v) =>
              v._tag === "Right" ? v.right.units : [],
            ),
            blocked: viewed.flatMap((v) =>
              v._tag === "Right" ? v.right.blocked : [],
            ),
          };
        }),
      validate: (ownerId, runId, unitId) =>
        read(ownerId, runId).pipe(
          Effect.map((result) => result.units.find((u) => u.unitId === unitId)),
        ),
    };
  }),
);
