import { Context, Effect, Layer } from "effect";
import type { KnowledgePackage } from "@baymax/contracts/research-curation";
import {
  LearningTreatment,
  learningFeatures,
} from "@baymax/contracts/learning-engine/treatment";
import {
  ResearchStore,
  type ResearchRepository,
} from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { TeachingMaterials } from "../../ports/teaching-materials.ts";
import { ResearchMemory } from "../memory/memory.service.ts";
import {
  approvedMaterials,
  loadResearchArtifacts,
} from "../curation/lesson-input.service.ts";
import { evidenceCurrent } from "../evidence/freshness.service.ts";
import {
  configuredTreatment,
  treatmentMatches,
} from "../../shared/treatment.service.ts";
import { attempt, now } from "../../shared/operation.ts";
import { missing } from "../research/investigation-state.service.ts";
import { critiqueLesson } from "./lesson-critic.policy.ts";
import {
  blockedLesson,
  blockedProjection,
  publicLesson,
} from "./lesson-handoff.policy.ts";

/** Detect candidate package identity even when active treatment is rolled back. */
export async function isLessonPackage(
  store: ResearchRepository,
  value: KnowledgePackage,
) {
  const first = value.researchRunIds[0];
  if (!first) return true;
  try {
    if ((await store.lessonDecisions(value.userId, first)).length) return true;
  } catch {
    return true;
  }
  for (const runId of value.researchRunIds) {
    const run = await store.findRun(value.userId, runId);
    if (!run) return true;
    const batch = await store.findBatch(value.userId, run.rankingBatchId);
    if (!batch) return true;
    const policy = LearningTreatment.safeParse(
      batch.batch.policyVersion.replace(/^pre-rank-v1-?/, ""),
    );
    if (
      policy.success
        ? learningFeatures(policy.data).lessonSelection
        : batch.batch.policyVersion !== "pre-rank-v1"
    )
      return true;
  }
  return false;
}
const makeLessonHandoff = Effect.gen(function* () {
  const store = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval,
    materials = yield* TeachingMaterials,
    memory = yield* ResearchMemory;
  const treatment = yield* configuredTreatment;
  const validate = (userId: string, runId: string) =>
    Effect.gen(function* () {
      const at = yield* now;
      const run = yield* attempt("lesson.run", () =>
        store.findRun(userId, runId),
      );
      if (!run) return yield* Effect.fail(missing());
      const objective = yield* attempt("lesson.objective", () =>
        store.runObjective(userId, runId),
      );
      const compatible = yield* attempt("lesson.treatment", () =>
        treatmentMatches(store, run, treatment),
      );
      if (!compatible || !learningFeatures(treatment).lessonSelection)
        return blockedLesson(runId, at, "unassessed", objective);
      const value = yield* attempt("lesson.package", () =>
        store.knowledgePackage(userId, runId),
      );
      if (!value) return blockedLesson(runId, at, "no-run", objective);
      const stored = yield* Effect.either(
        attempt("lesson.decisions", () => store.lessonDecisions(userId, runId)),
      );
      if (stored._tag === "Left" || !stored.right.length)
        return blockedLesson(runId, at, "unassessed", objective);
      const decisions = stored.right;
      const context = yield* inputs.read(userId);
      if (value.profileVersion !== context.context.profile.version)
        return blockedLesson(runId, at, "unassessed", objective, decisions);
      const freshness = yield* Effect.either(
        memory.checkPackage(userId, runId),
      );
      if (
        freshness._tag === "Left" ||
        (value.sequence.length && freshness.right.status !== "current")
      )
        return blockedLesson(runId, at, "no-access", objective, decisions);
      const artifacts = yield* Effect.either(
        attempt("lesson.artifacts", () =>
          Promise.all(
            value.researchRunIds.map((id) =>
              loadResearchArtifacts(store, userId, id),
            ),
          ),
        ),
      );
      if (artifacts._tag === "Left")
        return blockedLesson(runId, at, "no-run", objective, decisions);
      const loaded = yield* Effect.either(
        Effect.forEach(
          artifacts.right,
          (artifact) =>
            Effect.gen(function* () {
              const plan = yield* attempt("lesson.bound-plan", () =>
                store.runObjective(userId, artifact.run.id),
              );
              const approved = plan
                ? yield* approvedMaterials(
                    userId,
                    artifact.run,
                    plan.planVersion,
                    materials,
                  )
                : [];
              return { ...artifact, objective: plan, materials: approved };
            }),
          { concurrency: 2 },
        ),
      );
      if (loaded._tag === "Left")
        return blockedLesson(runId, at, "no-check", objective, decisions);
      const runs = loaded.right;
      const allFresh = yield* Effect.forEach(
        runs.flatMap((r) => r.bundles),
        (bundle) =>
          evidenceCurrent(userId, context.context, bundle).pipe(
            Effect.provideService(ResearchRetrieval, retrieval),
          ),
        { concurrency: 2 },
      );
      if (allFresh.some((x) => !x))
        return blockedLesson(runId, at, "no-access", objective, decisions);
      const allCompatible = yield* attempt("lesson.package-treatment", () =>
        Promise.all(runs.map((r) => treatmentMatches(store, r.run, treatment))),
      );
      if (allCompatible.some((x) => !x))
        return blockedLesson(runId, at, "unassessed", objective, decisions);
      const result = critiqueLesson(value, decisions, runs, context, at);
      if (!result.valid)
        return blockedLesson(runId, at, result.reason, objective, decisions);
      const latest = yield* inputs.read(userId);
      if (
        latest.context.profile.version !== context.context.profile.version ||
        JSON.stringify(latest.context.effective) !==
          JSON.stringify(context.context.effective) ||
        JSON.stringify(latest.context.topics) !==
          JSON.stringify(context.context.topics)
      )
        return blockedLesson(runId, at, "unassessed", objective, decisions);
      return publicLesson(runId, at, objective, result.decisions);
    });
  const binaryReady = (value: KnowledgePackage, runId: string) =>
    Effect.gen(function* () {
      const candidate = yield* attempt("lesson.v1-policy", () =>
        isLessonPackage(store, value),
      );
      if (!candidate) return true;
      // Binary clients can never receive a stored blocked/partial artifact.
      // The full independent validator is needed before any positive response.
      const stored = yield* Effect.either(
        attempt("lesson.v1-decisions", () =>
          store.lessonDecisions(value.userId, runId),
        ),
      );
      if (
        stored._tag === "Left" ||
        stored.right.length !== value.researchRunIds.length ||
        stored.right.some((d) => d.verdict.status !== "ready")
      )
        return false;
      const result = yield* Effect.either(validate(value.userId, runId));
      return result._tag === "Right" && result.right.status === "ready";
    });
  const projectV1 = (value: KnowledgePackage, runId: string) =>
    Effect.map(binaryReady(value, runId), (ready) =>
      ready ? value : blockedProjection(value),
    );
  return { validate, projectV1, binaryReady };
});
export class LessonHandoffGate extends Context.Tag("@baymax/LessonHandoffGate")<
  LessonHandoffGate,
  Effect.Effect.Success<typeof makeLessonHandoff>
>() {
  static readonly layer = Layer.effect(this, makeLessonHandoff);
}
