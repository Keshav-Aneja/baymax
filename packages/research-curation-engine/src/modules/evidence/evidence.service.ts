import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  EvidenceBundle,
  EvidenceRequest,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import {
  ResearchStore,
  type ResearchRepository,
} from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { ClaimExtractor } from "../../ports/claim-extractor.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  conflict,
  missing,
  move,
} from "../research/investigation-state.service.ts";
import { currentOpportunity } from "../research/investigation.policy.ts";
import { extractPassages, matchesOriginal } from "./passages.policy.ts";
import { extractClaims, validateDrafts } from "./extraction.policy.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import {
  configuredTreatment,
  requireTreatment,
} from "../../shared/treatment.service.ts";
import { buildEvidence } from "./evidence-build.policy.ts";

async function evidenceGuard(
  store: ResearchRepository,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  if (
    run.status !== "verifying" ||
    !(await store.ownsLease(userId, runId, leaseId, at))
  )
    throw conflict("Evidence run stopped or lease expired");
  return run;
}
const makeEvidence = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { contentDifficulty } = learningFeatures(treatment);
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval,
    extractor = yield* ClaimExtractor;
  const inspect = (userId: string, runId: string) =>
    attempt("evidence.inspect", async () => {
      if (!(await repository.findRun(userId, runId))) throw missing();
      return (await repository.evidenceBundle(userId, runId)) ?? null;
    });
  return {
    inspect,
    evaluate: (userId: string, runId: string, request: EvidenceRequest) =>
      Effect.gen(function* () {
        const previous = yield* inspect(userId, runId);
        if (previous) return previous;
        const leaseId = randomUUID();
        const acquire = Effect.gen(function* () {
          const at = yield* now;
          return yield* attempt("evidence.claim", () =>
            repository.transaction(async (store) => {
              const run = await store.findRun(userId, runId);
              if (!run) throw missing();
              await requireTreatment(store, run, treatment);
              if (!["analyzing", "verifying"].includes(run.status))
                throw conflict(
                  "Run must finish research retrieval before evidence evaluation",
                );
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
              await move(store, run, "verifying", at);
              return { run, allowModel: run.status === "analyzing" };
            }),
          );
        });
        const release = () =>
          attempt("evidence.release", () =>
            repository.releaseLease(userId, runId, leaseId),
          ).pipe(Effect.ignore);
        function block(message: string) {
          return Effect.gen(function* () {
            const at = yield* now;
            yield* attempt("evidence.block", () =>
              repository.transaction(async (store) =>
                move(
                  store,
                  await evidenceGuard(store, userId, runId, leaseId, at),
                  "blocked",
                  at,
                ),
              ),
            );
            return yield* Effect.fail(conflict(message));
          });
        }
        return yield* Effect.acquireUseRelease(
          acquire,
          ({ run, allowModel }) =>
            Effect.gen(function* () {
              const input = yield* inputs.read(userId);
              if (!currentOpportunity(input, run))
                return yield* block(
                  "Learner or opportunity changed; rerank before verification",
                );
              const results = yield* attempt("evidence.results", () =>
                repository.questionResults(userId, runId),
              );
              const documents = [
                ...new Map(
                  results
                    .flatMap((result) => result.documents)
                    .map((item) => [
                      item.document.id + ":" + item.document.version,
                      item,
                    ]),
                ).values(),
              ];
              const latest = yield* Effect.forEach(
                documents,
                (item) =>
                  retrieval.current(
                    userId,
                    input.context,
                    item.document.id,
                    item.document.version,
                  ),
                { concurrency: 2 },
              );
              if (
                documents.some(
                  (item, index) =>
                    latest[index]?.contentHash !== item.document.contentHash,
                )
              )
                return yield* block(
                  "A retrieved source version changed or is no longer authorized",
                );
              const passages = extractPassages(documents);
              const drafts = extractClaims(passages);
              let selected = drafts;
              let method: EvidenceBundle["extraction"] = "deterministic";
              if (request.useModel) {
                const remaining = {
                  maxDocuments:
                    run.budget.maxDocuments - run.usage.maxDocuments,
                  maxIterations:
                    run.budget.maxIterations - run.usage.maxIterations,
                  maxTokens: run.budget.maxTokens - run.usage.maxTokens,
                  maxCostMicros:
                    run.budget.maxCostMicros - run.usage.maxCostMicros,
                };
                const reservation =
                  allowModel && passages.length
                    ? extractor.reserve(passages, remaining)
                    : undefined;
                method = "fallback";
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
                  yield* attempt("evidence.reserve-model", () =>
                    repository.transaction(async (store) => {
                      const current = await evidenceGuard(
                        store,
                        userId,
                        runId,
                        leaseId,
                        at,
                      );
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
                        throw conflict("Research run changed");
                    }),
                  );
                  const proposed = yield* Effect.either(
                    extractor.extract(passages, reservation),
                  );
                  if (
                    proposed._tag === "Right" &&
                    validateDrafts(proposed.right, passages)
                  ) {
                    // Preserve deterministic source-reported extractions as well as model proposals.
                    selected = {
                      claims: [
                        ...drafts.claims,
                        ...proposed.right.claims,
                      ].slice(0, 100),
                    };
                    method = "model";
                  }
                }
              }
              const after = yield* inputs.read(userId);
              if (!currentOpportunity(after, run))
                return yield* block(
                  "Research eligibility changed during evidence evaluation",
                );
              const checked = yield* Effect.forEach(
                documents,
                (item) =>
                  retrieval.current(
                    userId,
                    after.context,
                    item.document.id,
                    item.document.version,
                  ),
                { concurrency: 2 },
              );
              if (
                documents.some(
                  (item, index) =>
                    checked[index]?.contentHash !== item.document.contentHash,
                ) ||
                passages.some(
                  (passage) =>
                    !checked.some(
                      (document) =>
                        document && matchesOriginal(passage, document),
                    ),
                )
              )
                return yield* block("Evidence passage could not be validated");
              const at = yield* now;
              const prerequisites = [
                ...new Set(
                  after.prerequisites
                    .filter((edge) =>
                      run.opportunity.topicIds.includes(edge.targetConceptId),
                    )
                    .map((edge) => edge.prerequisiteConceptId),
                ),
              ];
              const bundle = buildEvidence(
                run,
                passages,
                selected,
                method,
                prerequisites,
                at,
                contentDifficulty,
              );
              return yield* attempt("evidence.commit", () =>
                repository.transaction(async (store) => {
                  const current = await evidenceGuard(
                    store,
                    userId,
                    runId,
                    leaseId,
                    at,
                  );
                  await store.saveEvidenceBundle(bundle);
                  await move(store, current, "synthesizing", at);
                  const saved = await store.evidenceBundle(userId, runId);
                  if (!saved) throw conflict("Evidence bundle not persisted");
                  return saved;
                }),
              );
            }),
          release,
        );
      }),
  };
});
export class EvidenceEngine extends Context.Tag("@baymax/EvidenceEngine")<
  EvidenceEngine,
  Effect.Effect.Success<typeof makeEvidence>
>() {
  static readonly layer = Layer.effect(this, makeEvidence);
}
