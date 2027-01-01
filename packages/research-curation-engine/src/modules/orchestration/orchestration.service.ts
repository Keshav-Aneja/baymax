import { InvestigationEngine } from "../research/investigation.service.ts";
import { EvidenceEngine } from "../evidence/evidence.service.ts";
import { SynthesisEngine } from "../synthesis/synthesis.service.ts";
import { GapResolution } from "../gaps/gap-resolution.service.ts";
import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  ResearchCycle,
  ResearchCycleRequest,
  ResearchFeedback,
  CycleRunResult,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { CandidateRanking } from "../ranking/ranking.service.ts";
import { Curator } from "../curation/curation.service.ts";
import { ResearchMemory } from "../memory/memory.service.ts";
import { ResearchHandoffGate } from "./handoff.service.ts";
import { advanceResearch } from "./advance.service.ts";
import {
  cycleMetrics,
  sumBudget,
  withinBudget,
  evaluateCycles,
} from "./metrics.policy.ts";
import { attempt, now } from "../../shared/operation.ts";
import { conflict, missing } from "../research/investigation-state.service.ts";
import { isTerminal } from "../runs/run.policy.ts";

const makeOrchestration = Effect.gen(function* () {
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    ranking = yield* CandidateRanking,
    curator = yield* Curator,
    memory = yield* ResearchMemory,
    handoff = yield* ResearchHandoffGate;
  const investigation = yield* InvestigationEngine,
    evidence = yield* EvidenceEngine,
    synthesis = yield* SynthesisEngine,
    gaps = yield* GapResolution;
  const advance = (
    userId: string,
    runId: string,
    request: ResearchCycleRequest,
  ) =>
    advanceResearch(userId, runId, request).pipe(
      Effect.provideService(ResearchStore, repository),
      Effect.provideService(InvestigationEngine, investigation),
      Effect.provideService(EvidenceEngine, evidence),
      Effect.provideService(SynthesisEngine, synthesis),
      Effect.provideService(GapResolution, gaps),
    );
  const cycles = (userId: string) =>
    attempt("cycle.list", () => repository.cycles(userId));
  const loadRuns = (userId: string, ids: string[]) =>
    attempt("cycle.runs", async () => {
      const runs = await Promise.all(
        ids.map((id) => repository.findRun(userId, id)),
      );
      if (runs.some((run) => !run)) throw missing();
      return runs.filter((run): run is ResearchRun => run !== undefined);
    });
  const stats = (userId: string, runs: ResearchRun[], startedAt: string) =>
    Effect.gen(function* () {
      const evidence = yield* attempt("cycle.metrics", async () => {
        const bundles = [],
          questions = [],
          packages = [];
        for (const run of runs) {
          const [bundle, gaps, results, value] = await Promise.all([
            repository.evidenceBundle(userId, run.id),
            repository.gapReport(userId, run.id),
            repository.questionResults(userId, run.id),
            repository.knowledgePackage(userId, run.id),
          ]);
          if (bundle) bundles.push(bundle);
          for (const gap of gaps?.gaps ?? [])
            if (gap.followup) bundles.push(gap.followup);
          questions.push(...results);
          if (value) packages.push(value);
        }
        return { bundles, questions, packages };
      });
      const at = yield* now;
      return cycleMetrics(
        runs,
        evidence.bundles,
        evidence.questions,
        evidence.packages,
        Date.parse(at) - Date.parse(startedAt),
      );
    });
  return {
    cycles,
    feedback: (userId: string, input: ResearchFeedback) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("cycle.feedback", () =>
          repository.transaction(async (store) => {
            if (!(await store.knowledgePackage(userId, input.runId)))
              throw missing();
            const prior = (await store.feedback(userId)).find(
              (f) => f.id === input.id,
            );
            if (prior) {
              if (
                prior.runId !== input.runId ||
                prior.kind !== input.kind ||
                prior.note !== input.note
              )
                throw conflict("Feedback ID already used");
              return prior;
            }
            const value = { ...input, userId, createdAt: at };
            await store.saveFeedback(value);
            return value;
          }),
        );
      }),
    evaluation: (userId: string) =>
      Effect.gen(function* () {
        const [history, feedback] = yield* Effect.all([
          cycles(userId),
          attempt("cycle.read-feedback", () => repository.feedback(userId)),
        ]);
        return evaluateCycles(history, feedback);
      }),
    run: (userId: string, request: ResearchCycleRequest) =>
      Effect.gen(function* () {
        if (
          request.mode === "continuous" &&
          (request.useModel || request.runIds.length)
        )
          return yield* Effect.fail(
            conflict("Continuous maintenance does not research or call models"),
          );
        const previous = yield* attempt("cycle.previous", () =>
          repository.cycle(userId, request.id),
        );
        if (
          previous &&
          JSON.stringify(previous.request) !== JSON.stringify(request)
        )
          return yield* Effect.fail(
            conflict("Cycle ID already used for a different request"),
          );
        if (previous && previous.status !== "running" && !previous.retryable)
          return previous;
        const context = yield* inputs.read(userId);
        const leaseId = randomUUID(),
          at = yield* now;
        const initial: ResearchCycle = previous ?? {
          id: request.id,
          userId,
          profileVersion: context.context.profile.version,
          request,
          status: "running",
          ranked: false,
          runIds: [],
          results: [],
          metrics: cycleMetrics([], [], [], [], 0),
          startedAt: at,
          updatedAt: at,
          retryable: true,
        };
        const expires = (time: string) =>
          new Date(Date.parse(time) + 300000).toISOString();
        const acquire = attempt("cycle.claim", () =>
          repository.transaction(async (store) => {
            if (
              !(await store.claimCycleLease(
                userId,
                request.id,
                leaseId,
                at,
                expires(at),
              ))
            )
              throw conflict("Another research cycle is running");
            const current = await store.cycle(userId, request.id);
            if (
              current &&
              JSON.stringify(current.request) !== JSON.stringify(request)
            )
              throw conflict("Cycle ID already used");
            if (current && current.status !== "running" && !current.retryable)
              return current;
            const running = {
              ...(current ?? initial),
              status: "running" as const,
              updatedAt: at,
            };
            await store.saveCycle(running);
            return running;
          }),
        );
        const release = () =>
          attempt("cycle.release", () =>
            repository.releaseCycleLease(userId, request.id, leaseId),
          ).pipe(Effect.ignore);
        const save = (value: ResearchCycle) =>
          Effect.gen(function* () {
            const checkedAt = yield* now;
            return yield* attempt("cycle.checkpoint", () =>
              repository.transaction(async (store) => {
                if (
                  !(await store.ownsCycleLease(
                    userId,
                    request.id,
                    leaseId,
                    checkedAt,
                  ))
                )
                  throw conflict("Research cycle lease expired");
                if (
                  !(await store.claimCycleLease(
                    userId,
                    request.id,
                    leaseId,
                    checkedAt,
                    expires(checkedAt),
                  ))
                )
                  throw conflict("Research cycle lease lost");
                const updated = { ...value, updatedAt: checkedAt };
                await store.saveCycle(updated);
                return updated;
              }),
            );
          });
        const work = (start: ResearchCycle) =>
          Effect.gen(function* () {
            if (start.status !== "running") return start;
            let cycle = start;
            if (request.mode === "continuous") {
              yield* memory.search(userId, { query: "", limit: 100 });
              const records = yield* attempt("cycle.maintenance-runs", () =>
                repository.runs(userId),
              );
              const completed = records
                .filter((run) => run.status === "completed")
                .slice(0, 20);
              const maintenanceFailures: string[] = [];
              for (const run of completed) {
                const result = yield* memory
                  .checkPackage(userId, run.id)
                  .pipe(Effect.either);
                if (result._tag === "Left")
                  maintenanceFailures.push(run.id + ":" + result.left.kind);
                cycle = yield* save(cycle);
              }
              const at = yield* now;
              return yield* save({
                ...cycle,
                status: maintenanceFailures.length ? "partial" : "completed",
                retryable: maintenanceFailures.length > 0,
                ...(maintenanceFailures.length
                  ? {
                      failure:
                        "Maintenance checks failed: " +
                        maintenanceFailures.join(", "),
                    }
                  : {}),
                ranked: true,
                metrics: cycleMetrics(
                  [],
                  [],
                  [],
                  [],
                  Date.parse(at) - Date.parse(cycle.startedAt),
                ),
              });
            }
            if (!cycle.ranked) {
              if (context.context.profile.version !== cycle.profileVersion)
                return yield* save({
                  ...cycle,
                  status: "partial",
                  retryable: false,
                  failure: "Learner context changed before ranking",
                });
              const runs = request.runIds.length
                ? yield* loadRuns(userId, request.runIds)
                : (yield* ranking.rank(userId, request.ranking, request.id))
                    .runs;
              if (
                runs.length > request.ranking.maxRuns ||
                !withinBudget(
                  sumBudget(runs.map((run) => run.budget)),
                  request.ranking.budget,
                )
              )
                return yield* save({
                  ...cycle,
                  status: "partial",
                  retryable: false,
                  failure: "Requested research runs exceed cycle budget",
                });
              cycle = yield* save({
                ...cycle,
                ranked: true,
                runIds: runs.map((run) => run.id),
              });
            }
            // Individual stage services own their durable checkpoints; a restarted cycle resumes from stored run status.
            const failures = new Map<string, string>();
            for (let index = 0; index < cycle.runIds.length; index += 2) {
              cycle = yield* save(cycle);
              const ids = cycle.runIds.slice(index, index + 2);
              const results = yield* Effect.forEach(
                ids,
                (id) => advance(userId, id, request).pipe(Effect.either),
                { concurrency: 2 },
              );
              for (const [i, result] of results.entries()) {
                const id = ids[i];
                if (id && result._tag === "Left")
                  failures.set(
                    id,
                    result.left.kind + ": " + result.left.message,
                  );
              }
            }
            let runs = yield* loadRuns(userId, cycle.runIds);
            const ready = runs.filter(
              (run) => run.status === "curating" && !failures.has(run.id),
            );
            if (ready.length) {
              const feedback = yield* attempt("cycle.curation-feedback", () =>
                repository.feedback(userId),
              );
              const maxMinutes =
                feedback[0]?.kind === "too_long"
                  ? Math.max(1, Math.floor(request.maxMinutes * 0.8))
                  : request.maxMinutes;
              const result = yield* curator
                .curate(userId, {
                  runIds: ready.map((run) => run.id),
                  maxMinutes,
                  mode: request.ranking.mode,
                })
                .pipe(Effect.either);
              if (result._tag === "Left")
                for (const run of ready)
                  failures.set(
                    run.id,
                    result.left.kind + ": " + result.left.message,
                  );
            }
            runs = yield* loadRuns(userId, cycle.runIds);
            const results: CycleRunResult[] = yield* Effect.forEach(
              runs,
              (run) =>
                Effect.gen(function* () {
                  const value = yield* attempt("cycle.package", () =>
                    repository.knowledgePackage(userId, run.id),
                  );
                  let reason = failures.get(run.id);
                  if (run.status === "completed") {
                    const validation = yield* handoff
                      .validate(userId, run.id)
                      .pipe(Effect.either);
                    if (validation._tag === "Left")
                      reason =
                        validation.left.kind + ": " + validation.left.message;
                    else if (!validation.right.ready)
                      reason =
                        validation.right.reasons.join("; ") ||
                        "Handoff blocked";
                  } else if (!reason) reason = "Research " + run.status;
                  return {
                    runId: run.id,
                    status: run.status,
                    ...(reason ? { reason } : {}),
                    ...(value ? { packageId: value.id } : {}),
                  };
                }),
              { concurrency: 2 },
            );
            const metrics = yield* stats(userId, runs, cycle.startedAt);
            const retryable = runs.some((run) => !isTerminal(run.status));
            const allQualified = results.every(
              (result) => result.status === "completed" && !result.reason,
            );
            return yield* save({
              ...cycle,
              results,
              metrics,
              status: allQualified ? "completed" : "partial",
              retryable,
            });
          });
        return yield* Effect.acquireUseRelease(acquire, work, release).pipe(
          Effect.withSpan("research.orchestration", {
            attributes: { cycle: request.id, mode: request.mode },
          }),
        );
      }),
  };
});
export class ResearchOrchestration extends Context.Tag(
  "@baymax/ResearchOrchestration",
)<ResearchOrchestration, Effect.Effect.Success<typeof makeOrchestration>>() {
  static readonly layer = Layer.effect(this, makeOrchestration);
}
