import { Context, Effect, Layer } from "effect";
import type { ResearchHandoff } from "@baymax/contracts/research-curation";
import { ResearchInputs } from "../../ports/research-input.ts";
import { relevanceTarget } from "../../shared/relevance.policy.ts";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchMemory } from "../memory/memory.service.ts";
import {
  configuredTreatment,
  treatmentMatches,
} from "../../shared/treatment.service.ts";
import { attempt, now } from "../../shared/operation.ts";
import { missing } from "../research/investigation-state.service.ts";
import {
  LessonHandoffGate,
  isLessonPackage,
} from "./lesson-handoff.service.ts";
import { critiquePackage } from "./critic.policy.ts";
const makeHandoff = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const store = yield* ResearchStore,
    memory = yield* ResearchMemory,
    inputs = yield* ResearchInputs,
    lessonGate = yield* LessonHandoffGate;
  return {
    validate: (userId: string, runId: string) =>
      Effect.gen(function* () {
        const value = yield* attempt("handoff.load", () =>
          store.knowledgePackage(userId, runId),
        );
        if (!value) return yield* Effect.fail(missing());
        const at = yield* now;
        const freshness = yield* memory.checkPackage(userId, runId);
        const data = yield* attempt("handoff.artifacts", async () => {
          const runs = await Promise.all(
            value.researchRunIds.map((id) => store.findRun(userId, id)),
          );
          const briefs = await Promise.all(
            value.researchRunIds.map((id) => store.brief(userId, id)),
          );
          const bundles = [];
          for (const id of value.researchRunIds) {
            const initial = await store.evidenceBundle(userId, id),
              gaps = await store.gapReport(userId, id);
            if (initial) bundles.push(initial);
            for (const gap of gaps?.gaps ?? [])
              if (gap.followup)
                bundles.push(
                  gap.status === "resolved"
                    ? gap.followup
                    : { ...gap.followup, atoms: [] },
                );
          }
          return { runs, briefs, bundles };
        });
        const context = yield* inputs.read(userId);
        const targets = new Map(
          data.runs.flatMap((run, index) => {
            const brief = data.briefs[index];
            return run && brief
              ? [
                  [
                    run.id,
                    relevanceTarget(run, brief, context.context.topics),
                  ] as const,
                ]
              : [];
          }),
        );
        const compatible = yield* attempt("handoff.treatment", () =>
          Promise.all(
            data.runs.map((run) =>
              run
                ? treatmentMatches(store, run, treatment)
                : Promise.resolve(false),
            ),
          ),
        );
        const reasons = [
          ...(compatible.every(Boolean)
            ? []
            : ["Research treatment unavailable"]),
          ...freshness.reasons,
          ...critiquePackage(value, data.bundles, at, targets),
        ];
        if (
          value.userId !== userId ||
          data.runs.some((run) => !run) ||
          value.sequence.some(
            (item) =>
              !data.runs.some(
                (run) => run?.id === item.runId && run.status === "completed",
              ),
          )
        )
          reasons.push("Run ownership or completion invalid");
        const lessonCandidate = yield* attempt("handoff.lesson-policy", () =>
          isLessonPackage(store, value),
        );
        if (lessonCandidate) {
          const lesson = yield* Effect.either(
            lessonGate.validate(userId, runId),
          );
          if (lesson._tag !== "Right" || lesson.right.status !== "ready")
            reasons.push("Reviewed learning session is not ready");
        }
        if (!value.sequence.some((item) => item.runId === runId))
          reasons.push("Requested run did not contribute selected knowledge");
        const ready = freshness.status === "current" && reasons.length === 0;
        const result: ResearchHandoff = {
          contractVersion: 1,
          runId,
          ready,
          quality: ready ? "qualified" : "blocked",
          ...(ready ? { package: value } : {}),
          freshness,
          reasons,
          checkedAt: at,
        };
        return result;
      }),
  };
});
export class ResearchHandoffGate extends Context.Tag(
  "@baymax/ResearchHandoffGate",
)<ResearchHandoffGate, Effect.Effect.Success<typeof makeHandoff>>() {
  static readonly layer = Layer.effect(this, makeHandoff);
}
