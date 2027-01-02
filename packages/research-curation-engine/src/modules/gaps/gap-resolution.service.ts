import { randomUUID } from "node:crypto";
import { Context, Effect, Layer, Option } from "effect";
import type {
  GapReport,
  GapResolutionRequest,
  ResearchGap,
  RetrievedDocument,
  EvidencePassage,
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
  repairChoice,
  isCriterionGap,
} from "./criterion-repair.policy.ts";
import { gradeCoverage } from "../curation/coverage.policy.ts";
import { identifyGaps, makeGapReport } from "./gap.policy.ts";
import { guardGapRun } from "./gap-state.service.ts";
import { reserveGap } from "./gap-reservation.handler.ts";
import { checkpointGap } from "./gap-settlement.handler.ts";
import {
  liveObservationReplacement,
  observationPreview,
} from "./live-observation-repair.policy.ts";
import { inspectAdjacentAuthorizedContext } from "./observation-repair.policy.ts";

/** Composition-only, intentionally not an HTTP or provider setting. */
export class LocalObservationRepairCandidate extends Context.Tag(
  "@baymax/LocalObservationRepairCandidate",
)<LocalObservationRepairCandidate, boolean>() {}

const makeGapResolution = Effect.gen(function* () {
  const treatment = yield* configuredTreatment;
  const { uniqueSlots, criterionRepair, contentDifficulty } =
    learningFeatures(treatment);
  const localObservationCandidate =
    uniqueSlots &&
    criterionRepair &&
    Option.getOrElse(
      yield* Effect.serviceOption(LocalObservationRepairCandidate),
      () => false,
    );
  const repository = yield* ResearchStore,
    inputs = yield* ResearchInputs,
    retrieval = yield* ResearchRetrieval;
  const inspect = (userId: string, runId: string) =>
    attempt("gaps.inspect", async () => {
      if (!(await repository.findRun(userId, runId))) throw missing();
      return (await repository.gapReport(userId, runId)) ?? null;
    });
  const previewObservation = (
    userId: string,
    runId: string,
    request: GapResolutionRequest,
  ) =>
    Effect.gen(function* () {
      const data = yield* attempt("gaps.observation-preview", async () => {
        const run = await repository.findRun(userId, runId);
        if (!run) throw missing();
        const plan = await repository.runObjective(userId, runId);
        const primary = await repository.evidenceBundle(userId, runId);
        const groups = await repository.searchGroups(userId, runId);
        const gaps = await repository.gaps(userId, runId);
        const actions = await repository.criterionActions(userId, runId);
        const visited = await repository.investigatedVersions(userId, runId);
        return { run, plan, primary, groups, gaps, actions, visited };
      });
      const { run, plan, primary, groups, gaps, actions, visited } = data;
      if (
        !criterionRepair ||
        !uniqueSlots ||
        run.status !== "checking_gaps" ||
        !plan ||
        !primary ||
        plan.planningState !== "assessable" ||
        !groups.length
      )
        return observationPreview(
          runId,
          "No active, criterion-bound local repair run is eligible. Discovery-only provider attempts do not establish a local repair observation.",
        );
      if (gaps.some((gap) => gap.status === "investigating"))
        return observationPreview(
          runId,
          "An existing local reservation must settle before previewing another step.",
        );
      const context = yield* inputs.read(userId);
      if (!currentOpportunity(context, run))
        return observationPreview(
          runId,
          "The opportunity or learner context is no longer current.",
        );
      const fresh = yield* Effect.forEach(
        [
          primary,
          ...gaps.flatMap((gap) => (gap.followup ? [gap.followup] : [])),
        ],
        (bundle) =>
          evidenceCurrent(userId, context.context, bundle).pipe(
            Effect.provideService(ResearchRetrieval, retrieval),
          ),
        { concurrency: 2 },
      );
      if (fresh.some((value) => !value))
        return observationPreview(
          runId,
          "An existing evidence version or its authorization changed.",
        );
      if (
        gaps.some(
          (gap) =>
            gap.blocking &&
            gap.status === "open" &&
            gap.retrievable &&
            gap.claimIds.length > 0 &&
            gap.priority >= request.minimumPriority &&
            !isCriterionGap(run, plan, gap.id),
        )
      )
        return observationPreview(
          runId,
          "Ordinary blocking safety repair takes priority.",
        );
      const at = yield* now;
      const available = Math.min(
        1,
        run.budget.maxDocuments - run.usage.maxDocuments,
      );
      if (available <= 0 || run.usage.maxIterations >= run.budget.maxIterations)
        return observationPreview(
          runId,
          "No ordinary local repair allowance remains.",
        );
      const baseline = repairChoice({
        run,
        plan,
        groups,
        primary,
        gaps,
        actions,
        visited,
        context: context.context,
        minimumPriority: request.minimumPriority,
        documentLimit: available,
        at,
      });
      if (baseline.kind !== "action")
        return observationPreview(
          runId,
          "No remaining ordinary fixed action can be replaced at equal budget.",
        );
      const replacement = liveObservationReplacement({
        run,
        plan,
        groups,
        primary,
        gaps,
        actions,
        visited,
        context: context.context,
        request,
        contextInspectionAvailable: retrieval.currentKnown !== undefined,
        deadline: new Date(Date.parse(at) + 120000).toISOString(),
        at,
        baseline,
      });
      return observationPreview(
        runId,
        replacement
          ? "One potential equal-budget local substitution is observable. Dry-run only; no reservation, acquisition or proof of gain."
          : "No recurring, safely actionable observed local evidence gap warrants a distinct replacement.",
        replacement,
      );
    });
  return {
    inspect,
    previewObservation,
    resolve: (userId: string, runId: string, request: GapResolutionRequest) =>
      Effect.gen(function* () {
        const previous = yield* inspect(userId, runId);
        if (previous) return previous;
        const leaseId = randomUUID();
        const acquire = Effect.gen(function* () {
          const at = yield* now;
          const deadline = new Date(Date.parse(at) + 120000).toISOString();
          return yield* attempt("gaps.claim", () =>
            repository.transaction(async (store) => {
              const run = await store.findRun(userId, runId);
              if (!run) throw missing();
              await requireTreatment(store, run, treatment);
              if (run.status !== "checking_gaps")
                throw conflict("Cross-source synthesis is required");
              if (
                !(await store.claimLease(userId, runId, leaseId, at, deadline))
              )
                throw conflict("Research already running");
              return { run, deadline };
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
          ({ run, deadline }) =>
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
                // The candidate may use actual settled local observations only.
                // Revalidate their sources before the existing atomic reservation.
                if (localObservationCandidate) {
                  const previousBundles = yield* attempt(
                    "gaps.observation-freshness",
                    async () =>
                      (await repository.gaps(userId, runId)).flatMap((gap) =>
                        gap.followup ? [gap.followup] : [],
                      ),
                  );
                  const previousFresh = yield* Effect.forEach(
                    previousBundles,
                    (bundle) =>
                      evidenceCurrent(userId, context.context, bundle).pipe(
                        Effect.provideService(ResearchRetrieval, retrieval),
                      ),
                    { concurrency: 2 },
                  );
                  if (previousFresh.some((fresh) => !fresh))
                    return yield* block();
                }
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
                      ...(localObservationCandidate
                        ? {
                            observationCandidate: {
                              deadline,
                              contextInspectionAvailable:
                                retrieval.currentKnown !== undefined,
                            },
                          }
                        : {}),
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
                const observed = action?.observation;
                const retrievalWork =
                  observed && !localObservationCandidate
                    ? Effect.fail(
                        conflict(
                          "Observation candidate disabled; reserved step cannot dispatch.",
                        ),
                      )
                    : observed?.kind === "inspect-context"
                      ? Effect.gen(function* () {
                          const currentKnown =
                            retrieval.currentKnown?.bind(retrieval);
                          const priorPassages = [
                            ...evidence.passages,
                            ...gaps.flatMap(
                              (item) => item.followup?.passages ?? [],
                            ),
                          ];
                          const anchor = priorPassages.find(
                            (passage) =>
                              passage.id === observed.target.passageId &&
                              passage.documentId ===
                                observed.target.documentId &&
                              passage.documentVersion ===
                                observed.target.documentVersion,
                          );
                          if (!currentKnown || !anchor)
                            return yield* Effect.fail(
                              conflict("Exact context anchor unavailable"),
                            );
                          const document = yield* currentKnown(
                            userId,
                            context.context,
                            observed.target.documentId,
                            observed.target.documentVersion,
                          );
                          if (
                            !document ||
                            !anchor.sourceIds.some((id) =>
                              document.sourceIds.includes(id),
                            )
                          )
                            return yield* Effect.fail(
                              conflict(
                                "Context version or source rights changed",
                              ),
                            );
                          const seen = new Set(
                            priorPassages.map((passage) => passage.id),
                          );
                          const passages = inspectAdjacentAuthorizedContext(
                            observed,
                            anchor,
                            document,
                          ).filter((passage) => !seen.has(passage.id));
                          return { docs: [document], passages };
                        })
                      : retrieval
                          .retrieve(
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
                                  ...(observed ? { localOnly: true } : {}),
                                }
                              : undefined,
                          )
                          .pipe(
                            Effect.map((raw) => {
                              const docs = raw
                                .filter(
                                  (item) => !exclude.includes(item.document.id),
                                )
                                .slice(0, gap.documentLimit);
                              return { docs, passages: extractPassages(docs) };
                            }),
                          );
                const result = yield* Effect.either(retrievalWork);
                const docs: RetrievedDocument[] =
                  result._tag === "Right" ? result.right.docs : [];
                const passages: EvidencePassage[] =
                  result._tag === "Right" ? result.right.passages : [];
                const finishedAt = yield* now;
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
  /** Internal research candidate only. The default layer remains dry-run. */
  static withLocalObservationRepair() {
    return this.layer.pipe(
      Layer.provide(Layer.succeed(LocalObservationRepairCandidate, true)),
    );
  }
}
