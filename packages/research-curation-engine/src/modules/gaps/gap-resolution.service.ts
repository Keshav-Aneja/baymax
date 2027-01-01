import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  GapReport,
  GapResolutionRequest,
  ResearchGap,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import {
  ResearchStore,
  type ResearchRepository,
} from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { retrievedVersion } from "../research/document-allocation.policy.ts";
import {
  configuredTreatment,
  requireTreatment,
} from "../../shared/treatment.service.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  conflict,
  missing,
  move,
} from "../research/investigation-state.service.ts";
import { currentOpportunity } from "../research/investigation.policy.ts";
import { evidenceCurrent } from "../evidence/freshness.service.ts";
import { extractPassages } from "../evidence/passages.policy.ts";
import { extractClaims } from "../evidence/extraction.policy.ts";
import { buildEvidence } from "../evidence/evidence-build.policy.ts";
import { identifyGaps, resolveGap, makeGapReport } from "./gap.policy.ts";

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
    run.status !== "checking_gaps" ||
    !(await store.ownsLease(userId, runId, leaseId, at))
  )
    throw conflict("Gap resolution stopped or lease expired");
  return run;
}
const makeGapResolution = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { uniqueSlots } = learningFeatures(treatment);
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval;
  const inspect = (userId: string, runId: string) =>
    attempt("gaps.inspect", async () => {
      if (!(await repository.findRun(userId, runId))) throw missing();
      return (await repository.gapReport(userId, runId)) ?? null;
    });
  return {
    inspect,
    resolve: (userId: string, runId: string, request: GapResolutionRequest) =>
      Effect.gen(function* () {
        const previous = yield* inspect(userId, runId);
        if (previous) return previous;
        const leaseId = randomUUID();
        const acquire = Effect.gen(function* () {
          const at = yield* now;
          return yield* attempt("gaps.claim", () =>
            repository.transaction(async (store) => {
              const run = await store.findRun(userId, runId);
              if (!run) throw missing();
              await requireTreatment(store, run, treatment);
              if (run.status !== "checking_gaps")
                throw conflict("Cross-source synthesis is required");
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
          attempt("gaps.release", () =>
            repository.releaseLease(userId, runId, leaseId),
          ).pipe(Effect.ignore);
        const block = () =>
          Effect.gen(function* () {
            const at = yield* now;
            yield* attempt("gaps.block", () =>
              repository.transaction(async (store) =>
                move(
                  store,
                  await guard(store, userId, runId, leaseId, at),
                  "blocked",
                  at,
                ),
              ),
            );
            return yield* Effect.fail(
              conflict(
                "Research context or evidence changed; re-rank before using it",
              ),
            );
          });
        return yield* Effect.acquireUseRelease(
          acquire,
          (run) =>
            Effect.gen(function* () {
              const evidence = yield* attempt("gaps.evidence", () =>
                repository.evidenceBundle(userId, runId),
              );
              const synthesis = yield* attempt("gaps.synthesis", () =>
                repository.synthesis(userId, runId),
              );
              const brief = yield* attempt("gaps.brief", () =>
                repository.brief(userId, runId),
              );
              const results = yield* attempt("gaps.questions", () =>
                repository.questionResults(userId, runId),
              );
              if (!evidence || !synthesis || !brief)
                return yield* Effect.fail(
                  conflict("Research inputs incomplete"),
                );
              const initial = yield* inputs.read(userId);
              const fresh = yield* evidenceCurrent(
                userId,
                initial.context,
                evidence,
              ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
              if (!currentOpportunity(initial, run) || !fresh)
                return yield* block();
              const at = yield* now;
              yield* attempt("gaps.detect", () =>
                repository.transaction(async (store) => {
                  await guard(store, userId, runId, leaseId, at);
                  if (!(await store.gaps(userId, runId)).length)
                    for (const gap of identifyGaps(
                      run,
                      brief,
                      results,
                      evidence,
                      synthesis,
                      initial,
                      at,
                    ))
                      await store.saveGap(gap);
                }),
              );
              let stop: GapReport["stopReason"] =
                request.maxFollowups === 0
                  ? "bounded-research-limit"
                  : "no-high-value-resolvable-gaps";
              for (let index = 0; index < request.maxFollowups; index++) {
                const context = yield* inputs.read(userId);
                if (!currentOpportunity(context, run)) return yield* block();
                const checkedAt = yield* now;
                const reservation = yield* attempt("gaps.reserve", () =>
                  repository.transaction(async (store) => {
                    const current = await guard(
                      store,
                      userId,
                      runId,
                      leaseId,
                      checkedAt,
                    );
                    const gaps = await store.gaps(userId, runId);
                    const next =
                      gaps.find((gap) => gap.status === "investigating") ??
                      gaps.find(
                        (gap) =>
                          gap.status === "open" &&
                          gap.retrievable &&
                          gap.priority >= request.minimumPriority,
                      );
                    if (!next) return { kind: "none" as const };
                    if (next.status === "investigating")
                      return {
                        kind: "reserved" as const,
                        gap: next,
                        current,
                        gaps,
                      };
                    const attempted = gaps.filter(
                      (item) => item.documentLimit > 0,
                    ).length;
                    const perRepair = uniqueSlots
                      ? current.depth === "deep"
                        ? attempted === 0
                          ? 2
                          : 1
                        : 2
                      : 3;
                    const limit = Math.min(
                      perRepair,
                      current.budget.maxDocuments - current.usage.maxDocuments,
                    );
                    if (
                      limit <= 0 ||
                      current.usage.maxIterations >=
                        current.budget.maxIterations
                    )
                      return { kind: "budget" as const };
                    const reserved: ResearchGap = {
                      ...next,
                      status: "investigating",
                      documentLimit: limit,
                      updatedAt: checkedAt,
                    };
                    await store.saveGap(reserved);
                    const updated: ResearchRun = {
                      ...current,
                      usage: {
                        ...current.usage,
                        maxDocuments: current.usage.maxDocuments + limit,
                        maxIterations: current.usage.maxIterations + 1,
                      },
                      updatedAt: checkedAt,
                    };
                    if (!(await store.updateRun(updated, current.status)))
                      throw conflict("Run changed");
                    return {
                      kind: "reserved" as const,
                      gap: reserved,
                      current: updated,
                      gaps,
                    };
                  }),
                );
                if (reservation.kind === "none") break;
                if (reservation.kind === "budget") {
                  stop = "research-budget-exhausted";
                  break;
                }
                const { gap, current, gaps } = reservation;
                const chargedVersions = uniqueSlots
                  ? yield* attempt("gaps.investigated", () =>
                      repository.investigatedVersions(userId, runId),
                    )
                  : [];
                const exclude = [
                  ...new Set(
                    [
                      ...evidence.passages,
                      ...gaps.flatMap((item) => item.followup?.passages ?? []),
                      ...chargedVersions,
                    ].map((p) => p.documentId),
                  ),
                ];
                const result = yield* Effect.either(
                  retrieval.retrieve(
                    userId,
                    context.context,
                    run.opportunity,
                    gap.query,
                    gap.documentLimit,
                    exclude,
                  ),
                );
                const docs =
                  result._tag === "Right"
                    ? result.right
                        .filter((item) => !exclude.includes(item.document.id))
                        .slice(0, gap.documentLimit)
                    : [];
                const finishedAt = yield* now;
                const passages = extractPassages(docs);
                const supplemental = buildEvidence(
                  { ...current, id: current.id + "-" + gap.id.slice(-8) },
                  passages,
                  extractClaims(passages),
                  "deterministic",
                  [],
                  finishedAt,
                );
                const bundle = { ...supplemental, runId };
                const freshFollowup = yield* evidenceCurrent(
                  userId,
                  context.context,
                  bundle,
                ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
                if (!freshFollowup) return yield* block();
                const resolved = resolveGap(
                  gap,
                  evidence,
                  bundle,
                  finishedAt,
                  docs,
                );
                yield* attempt("gaps.checkpoint", () =>
                  repository.transaction(async (store) => {
                    const active = await guard(
                      store,
                      userId,
                      runId,
                      leaseId,
                      finishedAt,
                    );
                    await store.saveGap(
                      result._tag === "Left"
                        ? {
                            ...resolved,
                            status: "unresolvable",
                            resolution:
                              "Follow-up retrieval failed; uncertainty retained",
                          }
                        : resolved,
                    );
                    let charged = docs.length;
                    if (uniqueSlots) {
                      charged = 0;
                      for (const doc of docs)
                        if (
                          await store.recordInvestigatedVersion(
                            userId,
                            runId,
                            retrievedVersion(doc),
                          )
                        )
                          charged++;
                    }
                    const next = {
                      ...active,
                      usage: {
                        ...active.usage,
                        maxDocuments: Math.max(
                          0,
                          active.usage.maxDocuments -
                            gap.documentLimit +
                            charged,
                        ),
                      },
                      updatedAt: finishedAt,
                    };
                    if (!(await store.updateRun(next, active.status)))
                      throw conflict("Run changed");
                  }),
                );
                if (index === request.maxFollowups - 1)
                  stop = "bounded-research-limit";
              }
              const finishedAt = yield* now;
              const latest = yield* inputs.read(userId);
              const stillFresh = yield* evidenceCurrent(
                userId,
                latest.context,
                evidence,
              ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
              const savedGaps = yield* attempt("gaps.recheck", () =>
                repository.gaps(userId, runId),
              );
              const supplementalFreshness = yield* Effect.forEach(
                savedGaps.flatMap((gap) =>
                  gap.followup ? [gap.followup] : [],
                ),
                (bundle) =>
                  evidenceCurrent(userId, latest.context, bundle).pipe(
                    Effect.provideService(ResearchRetrieval, retrieval),
                  ),
                { concurrency: 2 },
              );
              if (
                !currentOpportunity(latest, run) ||
                !stillFresh ||
                supplementalFreshness.some((fresh) => !fresh)
              )
                return yield* block();
              return yield* attempt("gaps.commit", () =>
                repository.transaction(async (store) => {
                  const current = await guard(
                    store,
                    userId,
                    runId,
                    leaseId,
                    finishedAt,
                  );
                  const remaining = await store.gaps(userId, runId);
                  const finalized = remaining.map((gap): ResearchGap => {
                    if (gap.status !== "open" && gap.status !== "investigating")
                      return gap;
                    if (!gap.retrievable)
                      return {
                        ...gap,
                        status:
                          gap.type === "prerequisite"
                            ? "deferred"
                            : "unresolvable",
                        resolution:
                          gap.type === "prerequisite"
                            ? "Learner prerequisite remains undemonstrated"
                            : "Available metadata cannot establish empirical applicability",
                        updatedAt: finishedAt,
                      };
                    return {
                      ...gap,
                      status: "deferred",
                      resolution: stop,
                      updatedAt: finishedAt,
                    };
                  });
                  if (finalized.every((gap) => gap.status === "resolved"))
                    stop = "complete";
                  const report = makeGapReport(
                    current,
                    finalized,
                    evidence,
                    stop,
                    finishedAt,
                  );
                  await store.saveGapReport(report);
                  await move(store, current, "curating", finishedAt);
                  const saved = await store.gapReport(userId, runId);
                  if (!saved) throw conflict("Gap report not persisted");
                  return saved;
                }),
              );
            }),
          release,
        );
      }),
  };
});
export class GapResolution extends Context.Tag("@baymax/GapResolution")<
  GapResolution,
  Effect.Effect.Success<typeof makeGapResolution>
>() {
  static readonly layer = Layer.effect(this, makeGapResolution);
}
