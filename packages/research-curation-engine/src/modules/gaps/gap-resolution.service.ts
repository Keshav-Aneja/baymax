import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  GapReport,
  GapResolutionRequest,
  ResearchGap,
} from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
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
import {
  initialCriterionGaps,
  criterionFor,
  criterionEvidence,
} from "./criterion-repair.policy.ts";
import { gradeCoverage } from "../curation/coverage.policy.ts";
import { identifyGaps, makeGapReport } from "./gap.policy.ts";
import { guardGapRun } from "./gap-state.service.ts";
import { reserveGap } from "./gap-reservation.handler.ts";
import { checkpointGap } from "./gap-settlement.handler.ts";

const makeGapResolution = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { uniqueSlots, criterionRepair, contentDifficulty } =
    learningFeatures(treatment);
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
                  await guardGapRun(store, userId, runId, leaseId, at),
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
              const objective = criterionRepair
                ? yield* attempt("gaps.bound-objective", () =>
                    repository.runObjective(userId, runId),
                  )
                : undefined;
              const groups = objective
                ? yield* attempt("gaps.bound-groups", () =>
                    repository.searchGroups(userId, runId),
                  )
                : [];
              const repairPlan =
                objective?.planningState === "assessable" && groups.length
                  ? objective
                  : undefined;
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
                  await guardGapRun(store, userId, runId, leaseId, at);
                  if (!(await store.gaps(userId, runId)).length) {
                    const ordinary = identifyGaps(
                      run,
                      brief,
                      results,
                      evidence,
                      synthesis,
                      initial,
                      at,
                      Boolean(repairPlan),
                    );
                    const specific = repairPlan
                      ? initialCriterionGaps(
                          run,
                          repairPlan,
                          groups,
                          evidence,
                          initial.context,
                          at,
                        )
                      : [];
                    const ordered = repairPlan
                      ? [
                          ...ordinary.filter((g) => g.blocking),
                          ...specific,
                          ...ordinary.filter((g) => !g.blocking),
                        ]
                      : ordinary;
                    for (const gap of ordered.slice(0, 40))
                      await store.saveGap(gap);
                  }
                }),
              );
              let stop: GapReport["stopReason"] =
                request.maxFollowups === 0
                  ? "bounded-research-limit"
                  : "no-high-value-resolvable-gaps";
              let stopDetail: string | undefined;
              for (let index = 0; index < request.maxFollowups; index++) {
                const context = yield* inputs.read(userId);
                if (!currentOpportunity(context, run)) return yield* block();
                const checkedAt = yield* now;
                const reservation = yield* attempt("gaps.reserve", () =>
                  repository.transaction((store) =>
                    reserveGap(store, {
                      userId,
                      runId,
                      leaseId,
                      checkedAt,
                      request,
                      uniqueSlots,
                      repairPlan,
                      groups,
                      evidence,
                      context: context.context,
                    }),
                  ),
                );
                if (reservation.kind === "none") {
                  stopDetail =
                    "detail" in reservation ? reservation.detail : undefined;
                  break;
                }
                if (reservation.kind === "cap") {
                  stop = "bounded-research-limit";
                  break;
                }
                if (reservation.kind === "budget") {
                  stop = "research-budget-exhausted";
                  break;
                }
                const { gap, current, gaps, action } = reservation;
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
                const group =
                  action && groups.find((g) => g.id === action.groupId);
                const required =
                  repairPlan && action
                    ? criterionFor(repairPlan, action.criterionId)
                    : undefined;
                if (action && (!group || !required || !repairPlan))
                  return yield* Effect.fail(
                    conflict("Reserved criterion action lost its pinned scope"),
                  );
                const result = yield* Effect.either(
                  retrieval.retrieve(
                    userId,
                    context.context,
                    run.opportunity,
                    gap.query,
                    gap.documentLimit,
                    exclude,
                    group && repairPlan
                      ? {
                          groupContext: {
                            group,
                            plan: repairPlan,
                            priorVersions: chargedVersions,
                          },
                        }
                      : undefined,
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
                  required?.facet.confirmedPrerequisiteConceptIds ??
                    (repairPlan
                      ? initial.prerequisites
                          .filter((p) =>
                            run.opportunity.topicIds.includes(
                              p.targetConceptId,
                            ),
                          )
                          .map((p) => p.prerequisiteConceptId)
                      : []),
                  finishedAt,
                  contentDifficulty,
                );
                const bundle = { ...supplemental, runId };
                const freshFollowup = yield* evidenceCurrent(
                  userId,
                  context.context,
                  bundle,
                ).pipe(Effect.provideService(ResearchRetrieval, retrieval));
                if (!freshFollowup) return yield* block();
                if (repairPlan) {
                  const latestContext = yield* inputs.read(userId);
                  if (!currentOpportunity(latestContext, run))
                    return yield* block();
                }
                yield* attempt("gaps.checkpoint", () =>
                  repository.transaction((store) =>
                    checkpointGap(store, {
                      userId,
                      runId,
                      leaseId,
                      finishedAt,
                      uniqueSlots,
                      docs,
                      gap,
                      action,
                      criterion: required?.criterion,
                      evidence,
                      gaps,
                      bundle,
                      retrievalFailed: result._tag === "Left",
                      criterionAware: Boolean(repairPlan),
                    }),
                  ),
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
                  const current = await guardGapRun(
                    store,
                    userId,
                    runId,
                    leaseId,
                    finishedAt,
                  );
                  const remaining = await store.gaps(userId, runId);
                  const coverage = repairPlan
                    ? gradeCoverage(
                        repairPlan,
                        criterionEvidence(evidence, remaining),
                        undefined,
                      )
                    : undefined;
                  const promisedSupported =
                    !repairPlan ||
                    Boolean(
                      repairPlan.sessionFacetIds.length &&
                      repairPlan.sessionFacetIds.every(
                        (id) =>
                          coverage?.facets.find((f) => f.facetId === id)
                            ?.state === "supported",
                      ),
                    );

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
                      resolution: stopDetail ?? stop,
                      updatedAt: finishedAt,
                    };
                  });
                  if (
                    promisedSupported &&
                    finalized.every((gap) => gap.status === "resolved")
                  )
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
