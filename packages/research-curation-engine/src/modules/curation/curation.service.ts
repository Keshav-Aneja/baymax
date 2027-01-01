import { LessonHandoffGate } from "../orchestration/lesson-handoff.service.ts";
import { TeachingMaterials } from "../../ports/teaching-materials.ts";
import {
  approvedMaterials,
  loadResearchArtifacts,
} from "./lesson-input.service.ts";
import { selectLesson } from "./lesson-selection.policy.ts";
import { memoryEntries } from "../memory/memory.policy.ts";
import { Context, Effect, Layer } from "effect";
import {
  KnowledgePackage,
  type CurationRequest,
} from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import {
  configuredTreatment,
  requireTreatment,
} from "../../shared/treatment.service.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { attempt, now } from "../../shared/operation.ts";
import {
  conflict,
  missing,
  move,
} from "../research/investigation-state.service.ts";
import { currentOpportunity } from "../research/investigation.policy.ts";
import { evidenceCurrent } from "../evidence/freshness.service.ts";
import { curateKnowledge, packageId } from "./curation.policy.ts";

const makeCurator = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { stableSelection, lessonSelection } = learningFeatures(treatment);
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval,
    materials = yield* TeachingMaterials,
    lessonGate = yield* LessonHandoffGate;
  const inspect = (userId: string, runId: string) =>
    Effect.gen(function* () {
      const value = yield* attempt("curation.inspect", async () => {
        const run = await repository.findRun(userId, runId);
        if (!run) throw missing();
        await requireTreatment(repository, run, treatment);
        return (await repository.knowledgePackage(userId, runId)) ?? null;
      });
      return value ? yield* lessonGate.projectV1(value, runId) : null;
    });
  return {
    inspect,
    curate: (userId: string, request: CurationRequest) =>
      Effect.gen(function* () {
        const id = packageId(userId, request.runIds);
        const existing = yield* attempt("curation.existing", () =>
          repository.knowledgePackage(userId, request.runIds[0] ?? ""),
        );
        if (existing) {
          yield* attempt("curation.treatment", async () => {
            for (const runId of request.runIds) {
              const run = await repository.findRun(userId, runId);
              if (!run) throw missing();
              await requireTreatment(repository, run, treatment);
            }
          });
          if (existing.id !== id)
            return yield* Effect.fail(
              conflict("Run already curated in a different learning session"),
            );
          return yield* lessonGate.projectV1(existing, request.runIds[0] ?? "");
        }
        const candidates = yield* attempt("curation.load", async () => {
          const rows = [];
          for (const runId of request.runIds) {
            const run = await repository.findRun(userId, runId);
            if (!run) throw missing();
            await requireTreatment(repository, run, treatment);
            if (run.status !== "curating")
              throw conflict("Gap resolution is required");
            rows.push(await loadResearchArtifacts(repository, userId, runId));
          }
          return rows;
        });
        const block = (ids: string[], reason: string) =>
          Effect.gen(function* () {
            const at = yield* now;
            yield* attempt("curation.block-stale", () =>
              repository.transaction(async (store) => {
                for (const runId of ids) {
                  const current = await store.findRun(userId, runId);
                  if (current?.status === "curating")
                    await move(store, current, "blocked", at);
                }
              }),
            );
            return yield* Effect.fail(conflict(reason));
          });
        const context = yield* inputs.read(userId);
        const stale = candidates
          .filter((candidate) => !currentOpportunity(context, candidate.run))
          .map((candidate) => candidate.run.id);
        if (stale.length)
          return yield* block(
            stale,
            "Learner context or opportunity changed; re-rank",
          );
        const fresh = yield* Effect.forEach(
          candidates,
          (candidate) =>
            Effect.forEach(
              candidate.bundles,
              (bundle) =>
                evidenceCurrent(userId, context.context, bundle).pipe(
                  Effect.provideService(ResearchRetrieval, retrieval),
                ),
              { concurrency: 2 },
            ).pipe(
              Effect.map((results) => ({
                id: candidate.run.id,
                fresh: results.every(Boolean),
              })),
            ),
          { concurrency: 2 },
        );
        const outdated = fresh
          .filter((item) => !item.fresh)
          .map((item) => item.id);
        if (outdated.length)
          return yield* block(
            outdated,
            "Source versions changed; research again",
          );
        const latest = yield* inputs.read(userId);
        const changed = candidates
          .filter((candidate) => !currentOpportunity(latest, candidate.run))
          .map((candidate) => candidate.run.id);
        if (changed.length)
          return yield* block(
            changed,
            "Learner context changed during curation",
          );
        const at = yield* now;
        const mode = request.mode ?? candidates[0]?.mode ?? "mastery";
        const lessonInputs = lessonSelection
          ? yield* Effect.forEach(
              candidates,
              (candidate) =>
                Effect.gen(function* () {
                  const objective = yield* attempt(
                    "lesson.curation-objective",
                    () => repository.runObjective(userId, candidate.run.id),
                  );
                  const reviewed = objective
                    ? yield* approvedMaterials(
                        userId,
                        candidate.run,
                        objective.planVersion,
                        materials,
                      )
                    : [];
                  return { ...candidate, objective, materials: reviewed };
                }),
              { concurrency: 2 },
            )
          : [];
        const selected = lessonSelection
          ? yield* attempt("lesson.curation-select", async () =>
              selectLesson(id, lessonInputs, latest, { ...request, mode }, at),
            )
          : undefined;
        const value = yield* attempt("curation.validate", async () =>
          KnowledgePackage.parse(
            selected?.package ??
              curateKnowledge(
                id,
                candidates,
                latest,
                { ...request, mode },
                at,
                stableSelection,
              ),
          ),
        );
        const lessonDecisions = selected?.decisions;
        const committed = yield* attempt("curation.commit", () =>
          repository.transaction(async (store) => {
            const prior = await store.knowledgePackage(
              userId,
              request.runIds[0] ?? "",
            );
            if (prior) {
              if (prior.id !== id)
                throw conflict(
                  "Run already curated in a different learning session",
                );
              return prior;
            }
            for (const { run } of candidates) {
              const current = await store.findRun(userId, run.id);
              if (
                !current ||
                current.status !== "curating" ||
                current.profileVersion !== value.profileVersion
              )
                throw conflict("Research changed during curation");
              if (value.sequence.some((item) => item.runId === run.id)) {
                const validating = await move(store, current, "validating", at);
                await move(store, validating, "completed", at);
              } else if (value.quality === "blocked") {
                await move(store, current, "blocked", at);
              } else {
                await move(store, current, "deferred", at);
              }
            }
            await store.saveKnowledgePackage(value);
            if (lessonDecisions)
              await store.saveLessonDecisions(value, lessonDecisions);
            if (
              !lessonDecisions ||
              lessonDecisions.every((d) => d.verdict.status === "ready")
            )
              for (const entry of memoryEntries(value, at))
                await store.saveMemoryEntry(entry);
            await store.savePackageFreshness(userId, {
              packageId: value.id,
              version: value.version,
              status: value.quality === "qualified" ? "current" : "blocked",
              reasons:
                value.quality === "qualified"
                  ? []
                  : ["Curation did not select eligible knowledge"],
              checkedAt: at,
            });
            return value;
          }),
        );
        return yield* lessonGate.projectV1(committed, request.runIds[0] ?? "");
      }),
  };
});
export class Curator extends Context.Tag("@baymax/Curator")<
  Curator,
  Effect.Effect.Success<typeof makeCurator>
>() {
  static readonly layer = Layer.effect(this, makeCurator);
}
