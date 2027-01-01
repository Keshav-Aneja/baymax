import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  ResearchRun,
  SynthesisAdvice,
  SynthesisRequest,
} from "@baymax/contracts/research-curation";
import {
  ResearchStore,
  type ResearchRepository,
} from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { SynthesisAdvisor } from "../../ports/synthesis-advisor.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  conflict,
  missing,
  move,
} from "../research/investigation-state.service.ts";
import { currentOpportunity } from "../research/investigation.policy.ts";
import { evidenceCurrent } from "../evidence/freshness.service.ts";
import { synthesize } from "./synthesis.policy.ts";
import { validateAdvice } from "./alignment.policy.ts";

async function guard(
  store: ResearchRepository,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  if (
    run.status !== "synthesizing" ||
    !(await store.ownsLease(userId, runId, leaseId, at))
  )
    throw conflict("Synthesis stopped or lease expired");
  return run;
}
const makeSynthesis = Effect.gen(function* () {
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval,
    advisor = yield* SynthesisAdvisor;
  const inspect = (userId: string, runId: string) =>
    attempt("synthesis.inspect", async () => {
      if (!(await repository.findRun(userId, runId))) throw missing();
      return (await repository.synthesis(userId, runId)) ?? null;
    });
  return {
    inspect,
    build: (userId: string, runId: string, request: SynthesisRequest) =>
      Effect.gen(function* () {
        const previous = yield* inspect(userId, runId);
        if (previous) return previous;
        const leaseId = randomUUID();
        const acquire = Effect.gen(function* () {
          const at = yield* now;
          return yield* attempt("synthesis.claim", () =>
            repository.transaction(async (store) => {
              const run = await store.findRun(userId, runId);
              if (!run) throw missing();
              if (run.status !== "synthesizing")
                throw conflict("Claim evidence is required before synthesis");
              if (
                !(await store.claimLease(
                  userId,
                  runId,
                  leaseId,
                  at,
                  new Date(Date.parse(at) + 120000).toISOString(),
                ))
              )
                throw conflict("Research already running");
              return run;
            }),
          );
        });
        const release = () =>
          attempt("synthesis.release", () =>
            repository.releaseLease(userId, runId, leaseId),
          ).pipe(Effect.ignore);
        const block = (message: string) =>
          Effect.gen(function* () {
            const at = yield* now;
            yield* attempt("synthesis.block", () =>
              repository.transaction(async (store) =>
                move(
                  store,
                  await guard(store, userId, runId, leaseId, at),
                  "blocked",
                  at,
                ),
              ),
            );
            return yield* Effect.fail(conflict(message));
          });
        return yield* Effect.acquireUseRelease(
          acquire,
          (run) =>
            Effect.gen(function* () {
              const bundle = yield* attempt("synthesis.evidence", () =>
                repository.evidenceBundle(userId, runId),
              );
              if (!bundle)
                return yield* Effect.fail(
                  conflict("Evidence bundle unavailable"),
                );
              const input = yield* inputs.read(userId);
              const fresh = yield* evidenceCurrent(
                userId,
                input.context,
                bundle,
              ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
              if (!currentOpportunity(input, run) || !fresh)
                return yield* block(
                  "Evidence or learner changed before synthesis",
                );
              const ranking = yield* attempt("synthesis.ranking", () =>
                repository.findBatch(userId, run.rankingBatchId),
              );
              const pre = ranking?.batch.decisions.find(
                (item) => item.opportunityId === run.opportunity.id,
              );
              if (!pre || !ranking)
                return yield* Effect.fail(
                  conflict("Pre-research ranking unavailable"),
                );
              let advice: SynthesisAdvice | undefined;
              if (request.useModel && bundle.claims.length > 1) {
                const remaining = {
                  maxDocuments:
                    run.budget.maxDocuments - run.usage.maxDocuments,
                  maxIterations:
                    run.budget.maxIterations - run.usage.maxIterations,
                  maxTokens: run.budget.maxTokens - run.usage.maxTokens,
                  maxCostMicros:
                    run.budget.maxCostMicros - run.usage.maxCostMicros,
                };
                const reservation = advisor.reserve(bundle, remaining);
                if (
                  reservation &&
                  Number.isInteger(reservation.maxTokens) &&
                  reservation.maxTokens > 0 &&
                  reservation.maxTokens <= remaining.maxTokens &&
                  Number.isInteger(reservation.maxCostMicros) &&
                  reservation.maxCostMicros >= 0 &&
                  reservation.maxCostMicros <= remaining.maxCostMicros &&
                  reservation.maxOutputTokens <= reservation.maxTokens
                ) {
                  const at = yield* now;
                  const claimed = yield* attempt(
                    "synthesis.reserve-model",
                    () =>
                      repository.transaction(async (store) => {
                        const current = await guard(
                          store,
                          userId,
                          runId,
                          leaseId,
                          at,
                        );
                        if (!(await store.claimSynthesisModel(userId, runId)))
                          return false;
                        const next: ResearchRun = {
                          ...current,
                          usage: {
                            ...current.usage,
                            maxTokens:
                              current.usage.maxTokens + reservation.maxTokens,
                            maxCostMicros:
                              current.usage.maxCostMicros +
                              reservation.maxCostMicros,
                          },
                          updatedAt: at,
                        };
                        if (!(await store.updateRun(next, current.status)))
                          throw conflict("Run changed");
                        return true;
                      }),
                  );
                  if (claimed) {
                    const result = yield* Effect.either(
                      advisor.advise(bundle, reservation),
                    );
                    if (
                      result._tag === "Right" &&
                      validateAdvice(result.right, bundle)
                    )
                      advice = result.right;
                  }
                }
              }
              const latest = yield* inputs.read(userId);
              const stillFresh = yield* evidenceCurrent(
                userId,
                latest.context,
                bundle,
              ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
              if (!currentOpportunity(latest, run) || !stillFresh)
                return yield* block(
                  "Evidence or learner changed during synthesis",
                );
              const at = yield* now;
              const artifact = synthesize(
                run,
                bundle,
                latest.context.topics,
                pre,
                at,
                ranking.batch.request,
                advice,
                request.useModel,
              );
              return yield* attempt("synthesis.commit", () =>
                repository.transaction(async (store) => {
                  const current = await guard(
                    store,
                    userId,
                    runId,
                    leaseId,
                    at,
                  );
                  await store.saveSynthesis(artifact);
                  await move(store, current, "checking_gaps", at);
                  const saved = await store.synthesis(userId, runId);
                  if (!saved) throw conflict("Synthesis not persisted");
                  return saved;
                }),
              );
            }),
          release,
        );
      }),
  };
});
export class SynthesisEngine extends Context.Tag("@baymax/SynthesisEngine")<
  SynthesisEngine,
  Effect.Effect.Success<typeof makeSynthesis>
>() {
  static readonly layer = Layer.effect(this, makeSynthesis);
}
