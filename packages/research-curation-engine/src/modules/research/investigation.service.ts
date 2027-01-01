import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type { InvestigationRequest } from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchPlanner } from "../../ports/research-planner.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { allocateQuestionDocuments } from "./document-allocation.policy.ts";
import {
  configuredTreatment,
  requireTreatment,
} from "../../shared/treatment.service.ts";
import { attempt, now } from "../../shared/operation.ts";
import { reserveQuestionBatch } from "./question-reservation.handler.ts";
import { buildBrief, validPlan, targetedBrief } from "./brief.policy.ts";
import { currentOpportunity } from "./investigation.policy.ts";
import {
  conflict,
  missing,
  isExecutable,
  load,
  move,
  guarded,
  unresolved,
} from "./investigation-state.service.ts";

const makeInvestigation = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { uniqueSlots, targeted } = learningFeatures(treatment);
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    planner = yield* ResearchPlanner,
    retrieval = yield* ResearchRetrieval;
  const inspect = (userId: string, id: string) =>
    attempt("research.inspect", () => load(repository, userId, id));
  return {
    inspect,
    execute: (userId: string, runId: string, request: InvestigationRequest) =>
      Effect.gen(function* () {
        const start = yield* inspect(userId, runId);
        if (!isExecutable(start.run.status)) return start;
        const leaseId = randomUUID();
        const acquire = Effect.gen(function* () {
          const at = yield* now;
          return yield* attempt("research.claim", () =>
            repository.transaction(async (store) => {
              const run = await store.findRun(userId, runId);
              if (!run) throw missing();
              await requireTreatment(store, run, treatment);
              if (!isExecutable(run.status))
                throw conflict("Research run is no longer executable");
              if (
                !(await store.claimLease(
                  userId,
                  runId,
                  leaseId,
                  at,
                  new Date(Date.parse(at) + 120_000).toISOString(),
                ))
              )
                throw conflict("Research already running");
              return run;
            }),
          );
        });
        const release = () =>
          attempt("research.release", () =>
            repository.releaseLease(userId, runId, leaseId),
          ).pipe(Effect.ignore);
        const work = Effect.gen(function* () {
          const input = yield* inputs.read(userId);
          const initial = yield* inspect(userId, runId);
          const checkAt = yield* now;
          if (!currentOpportunity(input, initial.run)) {
            yield* attempt("research.stale", () =>
              repository.transaction(async (store) =>
                move(
                  store,
                  await guarded(store, userId, runId, leaseId, checkAt),
                  "blocked",
                  checkAt,
                ),
              ),
            );
            return yield* inspect(userId, runId);
          }
          const objective = targeted
            ? yield* attempt("research.bound-objective", () =>
                repository.runObjective(userId, runId),
              )
            : undefined;
          const groups =
            targeted && objective
              ? yield* attempt("research.bound-groups", () =>
                  repository.searchGroups(userId, runId),
                )
              : [];
          let brief = initial.brief;
          if (!brief) {
            const planning = yield* attempt("research.planning", () =>
              repository.transaction(async (store) =>
                move(
                  store,
                  await guarded(store, userId, runId, leaseId, checkAt),
                  "planning",
                  checkAt,
                ),
              ),
            );
            brief =
              objective && groups.length
                ? targetedBrief(
                    planning,
                    input.context,
                    checkAt,
                    objective,
                    groups,
                  )
                : buildBrief(planning, input.context, checkAt);
            // A charged but interrupted planner is never automatically reissued.
            const reserve =
              !targeted && request.useModel && planning.usage.maxTokens === 0
                ? planner.reserve(brief, planning.budget)
                : undefined;
            if (
              reserve &&
              Number.isInteger(reserve.maxTokens) &&
              reserve.maxTokens > 0 &&
              reserve.maxTokens <= planning.budget.maxTokens &&
              Number.isInteger(reserve.maxCostMicros) &&
              reserve.maxCostMicros >= 0 &&
              reserve.maxCostMicros <= planning.budget.maxCostMicros &&
              Number.isInteger(reserve.maxOutputTokens) &&
              reserve.maxOutputTokens > 0 &&
              reserve.maxOutputTokens <= reserve.maxTokens
            ) {
              yield* attempt("research.reserve-model", () =>
                repository.transaction(async (store) => {
                  const run = await guarded(
                    store,
                    userId,
                    runId,
                    leaseId,
                    checkAt,
                  );
                  const updated = {
                    ...run,
                    usage: {
                      ...run.usage,
                      maxTokens: reserve.maxTokens,
                      maxCostMicros: reserve.maxCostMicros,
                    },
                    updatedAt: checkAt,
                  };
                  if (!(await store.updateRun(updated, run.status)))
                    throw conflict("Run changed");
                }),
              );
              const proposed = yield* Effect.either(
                planner.plan(brief, reserve),
              );
              brief =
                proposed._tag === "Right" && validPlan(proposed.right)
                  ? { ...brief, plan: proposed.right, planner: "model" }
                  : { ...brief, planner: "fallback" };
            } else if (request.useModel && !targeted)
              brief = { ...brief, planner: "fallback" };
            const finalBrief = brief;
            const at = yield* now;
            yield* attempt("research.brief", () =>
              repository.transaction(async (store) => {
                const run = await guarded(store, userId, runId, leaseId, at);
                await store.saveBrief(finalBrief);
                await move(store, run, "retrieving", at);
              }),
            );
          }
          // At most eight questions, and each fresh retrieval reserves its budget before dispatch.
          for (let wave = 0; wave < 8; wave++) {
            const at = yield* now;
            const snapshot = yield* inspect(userId, runId);
            const context = yield* inputs.read(userId);
            if (!currentOpportunity(context, snapshot.run)) {
              yield* attempt("research.block", () =>
                repository.transaction(async (store) =>
                  move(
                    store,
                    await guarded(store, userId, runId, leaseId, at),
                    "blocked",
                    at,
                  ),
                ),
              );
              return yield* inspect(userId, runId);
            }
            const plan = brief;
            const pending = yield* attempt("research.reserve-questions", () =>
              repository.transaction(async (store) => {
                return reserveQuestionBatch(
                  store,
                  plan,
                  userId,
                  runId,
                  leaseId,
                  at,
                  uniqueSlots,
                );
              }),
            );
            if (!pending.length) {
              const current = yield* inspect(userId, runId);
              if (current.results.length === plan.plan.questions.length) break;
              // Continue one wave to classify any dependent questions whose prerequisite was just marked unresolved.
              continue;
            }
            const outcomes = yield* Effect.forEach(
              pending,
              (item) => {
                const group = groups.find((g) => g.id === item.question.id);
                return retrieval
                  .retrieve(
                    userId,
                    context.context,
                    snapshot.run.opportunity,
                    item.question.query,
                    item.result.documentLimit,
                    undefined,
                    uniqueSlots
                      ? {
                          returnPool: true,
                          ...(group && objective
                            ? { groupContext: { group, plan: objective } }
                            : {}),
                        }
                      : undefined,
                  )
                  .pipe(Effect.either);
              },
              { concurrency: 2 },
            );
            const finishedAt = yield* now;
            if (uniqueSlots) {
              const fresh = yield* inputs.read(userId);
              if (!currentOpportunity(fresh, snapshot.run)) {
                yield* attempt("research.block-before-settlement", () =>
                  repository.transaction(async (store) =>
                    move(
                      store,
                      await guarded(store, userId, runId, leaseId, finishedAt),
                      "blocked",
                      finishedAt,
                    ),
                  ),
                );
                return yield* inspect(userId, runId);
              }
            }
            yield* attempt("research.checkpoint", () =>
              repository.transaction(async (store) => {
                const current = await guarded(
                  store,
                  userId,
                  runId,
                  leaseId,
                  finishedAt,
                );
                let unused = 0;
                const allocation = uniqueSlots
                  ? allocateQuestionDocuments(
                      pending.map((item, index) => ({
                        questionId: item.question.id,
                        limit: item.result.documentLimit,
                        documents:
                          outcomes[index]?._tag === "Right"
                            ? outcomes[index].right
                            : [],
                      })),
                      await store.investigatedVersions(userId, runId),
                    )
                  : undefined;
                for (const [index, outcome] of outcomes.entries()) {
                  const prior = pending[index];
                  if (!prior) continue;
                  const docs =
                    outcome._tag === "Right"
                      ? allocation
                        ? (allocation.documents.get(prior.question.id) ?? [])
                        : outcome.right.slice(0, prior.result.documentLimit)
                      : [];
                  unused +=
                    prior.result.documentLimit -
                    (uniqueSlots ? 0 : docs.length);
                  await store.saveQuestionResult({
                    ...prior.result,
                    status:
                      outcome._tag === "Left"
                        ? "failed"
                        : docs.length
                          ? "retrieved"
                          : "unresolved",
                    documents: docs,
                    updatedAt: finishedAt,
                    ...(!docs.length
                      ? {
                          reason:
                            outcome._tag === "Left"
                              ? "retrieval-failed"
                              : "no-authorized-documents",
                        }
                      : {}),
                  });
                }
                if (allocation) {
                  for (const version of allocation.newly)
                    if (
                      await store.recordInvestigatedVersion(
                        userId,
                        runId,
                        version,
                      )
                    )
                      unused--;
                }
                if (unused > 0) {
                  const next = {
                    ...current,
                    usage: {
                      ...current.usage,
                      maxDocuments: Math.max(
                        0,
                        current.usage.maxDocuments - unused,
                      ),
                    },
                    updatedAt: finishedAt,
                  };
                  if (!(await store.updateRun(next, current.status)))
                    throw conflict("Run changed");
                }
              }),
            );
          }
          const at = yield* now;
          const finalBrief = brief;
          yield* attempt("research.retrieval-complete", () =>
            repository.transaction(async (store) => {
              const run = await guarded(store, userId, runId, leaseId, at);
              const results = await store.questionResults(userId, runId);
              for (const question of finalBrief.plan.questions)
                if (
                  !results.some((result) => result.questionId === question.id)
                )
                  await store.saveQuestionResult(
                    unresolved(run, question, "research-limit-reached", at),
                  );
              if (results.some((result) => result.documents.length > 0))
                await move(store, run, "analyzing", at);
              else
                await move(
                  store,
                  run,
                  results.some(
                    (result) => result.reason === "budget-exhausted",
                  ) ||
                    run.usage.maxIterations >= run.budget.maxIterations ||
                    run.usage.maxDocuments >= run.budget.maxDocuments
                    ? "budget_exhausted"
                    : "blocked",
                  at,
                );
            }),
          );
          return yield* inspect(userId, runId);
        });
        return yield* Effect.acquireUseRelease(acquire, () => work, release);
      }),
  };
});
export class InvestigationEngine extends Context.Tag(
  "@baymax/InvestigationEngine",
)<InvestigationEngine, Effect.Effect.Success<typeof makeInvestigation>>() {
  static readonly layer = Layer.effect(this, makeInvestigation);
}
