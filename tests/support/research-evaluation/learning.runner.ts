import assert from "node:assert/strict";
import { Effect, type Layer } from "effect";
import {
  ResearchAdvisor,
  type AdvisorUsage,
} from "@baymax/research-curation-engine/research-advisor";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { KnowledgeStore } from "@baymax/knowledge-opportunity-engine/ports";
import { shadowVerdict } from "@baymax/research-curation-engine/policies/coverage";
import { loadResearchArtifacts } from "../../../packages/research-curation-engine/src/modules/curation/lesson-input.service.ts";
import { selectLesson } from "@baymax/research-curation-engine/policies/lesson-selection";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import {
  DiscoveryMatch,
  DiscoveryRun,
  Document,
  GatewaySearchResult,
  KnowledgeOpportunity,
  LearningPlan,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankingBatch,
  LessonHandoff,
  ResearchCycle,
} from "@baymax/contracts/research-curation";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../persistence/database.lifecycle.ts";
import { readRun, request } from "./benchmark.runner.ts";
import { fixtureUrl } from "./benchmark.validators.ts";
import { learningReplay } from "./learning.replay.ts";
import { learningTrace } from "./learning.trace.ts";
import type { CaseInput } from "./learning.validators.ts";
import type { LearningObservation, Trial } from "./learning.observation.ts";

export const learningBudget = {
  maxDocuments: 25,
  maxIterations: 8,
  maxTokens: 0,
  maxCostMicros: 0,
};
const userToken = "synthetic-benchmark-token-0000000000";
const userId = "benchmark-learner";

export interface OfflineAcquisition {
  replay: ReturnType<typeof learningReplay>;
  seedIds?: readonly string[];
  acquire(
    call: (path: string, body?: object) => Promise<unknown>,
  ): Promise<void>;
}
export interface OfflineAdvisorHarness {
  layer: Layer.Layer<ResearchAdvisor>;
  observe: (usage: AdvisorUsage) => void;
}
export async function runLearningCase(
  input: CaseInput,
  trial: Trial,
  observeDecisions = true,
  acquisition?: OfflineAcquisition,
  advisor?: OfflineAdvisorHarness,
): Promise<LearningObservation> {
  const { arm, minutes, reverse, requestKey } = trial;
  const cold = arm === "cold-gateway" || arm === "cold-legacy";
  const forced = arm.startsWith("seed-plus-");
  const crossref =
    cold || arm === "seed-plus-leads" || arm === "seed-plus-both";
  const arxiv =
    arm === "cold-gateway" ||
    arm === "seed-plus-advanced" ||
    arm === "seed-plus-both";
  const ordered = <T>(items: T[]) => (reverse ? [...items].reverse() : items);
  const replay =
    acquisition?.replay ??
    learningReplay(
      input.topic,
      crossref ? ordered(input.leads) : [],
      arxiv ? ordered(input.papers) : [],
      arxiv && input.papers.length === 0,
    );
  const db = await createTestDatabase();
  const trace = learningTrace();
  let unexpectedHttp = 0;
  const offlineFetch: typeof fetch = async () => {
    unexpectedHttp++;
    throw Error("Offline acquisition: outbound HTTP is forbidden");
  };
  const runtime = createRuntime(
    db.url,
    undefined,
    acquisition || advisor ? offlineFetch : undefined,
    replay.layer,
    {},
    observeDecisions ? trace.observe : undefined,
    trial.treatment ?? "legacy",
    undefined,
    advisor?.layer,
  );
  const app = createServer(runtime, { userId, userToken });
  const call = (path: string, body?: object) => request(app, path, body);
  try {
    await call("/topics", {
      id: input.id,
      label: input.topic,
      kind: "concept",
      aliases: input.aliases,
    });
    if (trial.intentOnly)
      await call("/events", {
        id: "intent-only",
        occurredAt: "2027-01-01T00:00:00.000Z",
        type: "exploration.budget",
        percent: 0,
        editionSize: 10,
      });
    const context = LearnerContext.parse(await call("/context"));
    await call("/events", {
      id: "learning-goal",
      occurredAt: "2027-01-01T00:00:00.000Z",
      type: "preferences.reviewed",
      expectedVersion: context.profile.version,
      changes: [
        {
          kind: "interest",
          topic: input.id,
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        {
          kind: "goal",
          topic: input.id,
          mode: "mastery",
          objective: input.goal,
        },
      ],
    });
    if (!cold || acquisition?.seedIds?.length)
      for (const note of ordered(input.seeds).filter(
        (note) =>
          !acquisition?.seedIds || acquisition.seedIds.includes(note.id),
      )) {
        const source = Source.parse(
          await call("/knowledge/sources", {
            kind: "manual",
            name: "Synthetic " + note.id,
            access: "private",
          }),
        );
        await call("/knowledge/imports", {
          sourceId: source.id,
          document: {
            canonicalUrl: fixtureUrl(input.id, note.id),
            title: note.title,
            description: note.text,
            type: "article",
            access: "private",
          },
        });
      }
    const start = performance.now();
    if (acquisition) await acquisition.acquire(call);
    else if (forced) {
      const result = GatewaySearchResult.parse(
        await call("/knowledge/research-gateway/search", {
          query: input.topic,
          providers: [
            ...(crossref ? ["crossref"] : []),
            ...(arxiv ? ["arxiv"] : []),
          ],
          consent: true,
          limit: 10,
        }),
      );
      assert.equal(
        result.status,
        "succeeded",
        JSON.stringify(result.executions.map((e) => e.reason)),
      );
    }
    const afterAcquisition = performance.now();
    const discovery = DiscoveryRun.parse(
      await call("/knowledge/orchestration/run", {
        mode: "personalized",
        maxMinutes: minutes,
        maxQueries: 10,
        maxExternalQueries: acquisition
          ? 0
          : cold || arm === "warm-default"
            ? 2
            : 0,
        ...(!acquisition && (arm === "cold-gateway" || arm === "warm-default")
          ? { externalProviders: ["crossref", "arxiv"] }
          : {}),
        useModel: false,
      }),
    );
    replay.assertConsumed();
    assert.equal(discovery.metrics.sourceFailures, 0);
    assert.equal(discovery.metrics.modelCalls, 0);
    assert.ok(
      discovery.metrics.queries <= 10 && discovery.metrics.externalQueries <= 2,
    );
    if (learningFeatures(trial.treatment ?? "legacy").targeted)
      assert.ok(
        discovery.metrics.queries + discovery.metrics.externalQueries <= 10,
        "Combined query budget exceeded",
      );
    const afterDiscovery = performance.now();
    const documents = Document.array().parse(
      await call("/knowledge/documents"),
    );
    const opportunities = KnowledgeOpportunity.array().parse(
      await call("/knowledge/opportunities/qualified"),
    );
    const preCycle = performance.now();
    const cycle = ResearchCycle.parse(
      await call("/research/cycles", {
        id: requestKey,
        mode: "personalized",
        ranking: { mode: "mastery", maxRuns: 1, budget: learningBudget },
        maxMinutes: minutes,
        useModel: false,
      }),
    );
    const afterResearch = performance.now();
    const runs = await Promise.all(cycle.runIds.map((id) => readRun(app, id)));
    const end = performance.now();
    // Snapshot before reconstructed diagnostic reads so the trace is the actual measured execution.
    const decisionTrace = trace.snapshot();
    const durableInvestigatedVersions = await Effect.runPromise(
      Effect.flatMap(ResearchStore, (store) =>
        Effect.promise(async () => {
          const versionSets = await Promise.all(
            cycle.runIds.map((id) => store.investigatedVersions(userId, id)),
          );
          return versionSets.reduce(
            (sum, versions) => sum + versions.length,
            0,
          );
        }),
      ).pipe(Effect.provide(postgresRepositories(db.url))),
    );
    if (
      learningFeatures(trial.treatment ?? "legacy").uniqueSlots &&
      runs.every(
        (run) =>
          !["pending", "planning", "retrieving", "checking_gaps"].includes(
            run.investigation.run.status,
          ),
      )
    )
      assert.equal(
        cycle.metrics.used.maxDocuments,
        durableInvestigatedVersions,
        "Unique-version settlement differs from durable ledger",
      );
    const durations = {
      acquisition: Math.round(afterAcquisition - start),
      discovery: Math.round(afterDiscovery - afterAcquisition),
      research: Math.round(afterResearch - preCycle),
      handoff: Math.round(end - afterResearch),
    };
    // Diagnostic read against the immutable post-ingestion corpus. No extra production queries or gold inputs.
    const plan = LearningPlan.array()
      .parse(await call("/knowledge/learning/plans"))
      .find((p) => p.id === discovery.planId);
    const intent = plan?.intents.find((i) => i.topicIds.includes(input.id));
    const pool = intent
      ? DiscoveryMatch.array().parse(
          await call("/knowledge/discovery/search", {
            query: intent.query.slice(0, 300),
            limit: 25,
          }),
        )
      : [];
    const ranking =
      RankingBatch.array().parse(await call("/research/rankings"))[0]
        ?.decisions ?? [];
    const questionPools = new Map<string, DiscoveryMatch[]>();
    for (const run of runs)
      for (const q of run.investigation.brief?.plan.questions ?? []) {
        const result = run.investigation.results.find(
          (r) => r.questionId === q.id,
        );
        if (result?.documentLimit)
          questionPools.set(
            q.id,
            DiscoveryMatch.array().parse(
              await call("/knowledge/discovery/search", {
                query: q.query,
                limit: Math.min(100, result.documentLimit * 5),
              }),
            ),
          );
      }
    const objectiveShadows =
      learningFeatures(trial.treatment ?? "legacy").objectivePlans && plan
        ? await Effect.runPromise(
            Effect.gen(function* () {
              const knowledge = yield* KnowledgeStore;
              const research = yield* ResearchStore;
              const plans = yield* Effect.promise(() =>
                knowledge.objectivePlans(
                  userId,
                  plan.intents.map((i) => i.id),
                ),
              );
              assert.equal(
                plans.length,
                plan.intents.length,
                "Candidate intent lost its immutable objective",
              );
              return yield* Effect.forEach(plans, (objective) =>
                Effect.gen(function* () {
                  const run = runs.find(
                    (item) =>
                      item.investigation.run.opportunity.learningIntentId ===
                      objective.intentId,
                  );
                  if (!run)
                    return {
                      plan: objective,
                      verdict: shadowVerdict(objective, [], []),
                    };
                  const binding = yield* Effect.promise(() =>
                    research.runObjective(userId, run.investigation.run.id),
                  );
                  assert.deepEqual(
                    binding,
                    objective,
                    "Run must use its exact objective snapshot",
                  );
                  const bundles = [
                    ...(run.evidence ? [run.evidence] : []),
                    ...(run.gaps?.gaps.flatMap((gap) =>
                      gap.followup
                        ? [
                            {
                              ...gap.followup,
                              atoms:
                                gap.status === "resolved"
                                  ? gap.followup.atoms
                                  : [],
                            },
                          ]
                        : [],
                    ) ?? []),
                  ];
                  const sequence = run.handoff?.ready
                    ? (run.handoff.package?.sequence ?? [])
                    : [];
                  return {
                    plan: objective,
                    verdict: shadowVerdict(
                      objective,
                      bundles,
                      sequence,
                      run.investigation.run.id,
                    ),
                  };
                }),
              );
            }).pipe(Effect.provide(postgresRepositories(db.url))),
          )
        : [];
    const diagnostics = learningFeatures(trial.treatment ?? "legacy").targeted
      ? await Effect.runPromise(
          Effect.flatMap(ResearchStore, (store) =>
            Effect.promise(async () => {
              const groups = (
                await Promise.all(
                  cycle.runIds.map((id) => store.searchGroups(userId, id)),
                )
              ).flat();
              const actions = (
                await Promise.all(
                  cycle.runIds.map((id) => store.criterionActions(userId, id)),
                )
              ).flat();
              return { searchGroups: groups, criterionActions: actions };
            }),
          ).pipe(Effect.provide(postgresRepositories(db.url))),
        )
      : { searchGroups: [], criterionActions: [] };
    const lessonContext =
      trial.treatment === "phase05-shadow" ||
      trial.treatment === "phase06-shadow"
        ? LearnerContext.parse(await call("/context"))
        : context;
    const lessonHandoffs = learningFeatures(trial.treatment ?? "legacy")
      .lessonSelection
      ? await Promise.all(
          cycle.runIds.map(async (id) =>
            LessonHandoff.parse(
              await call("/research/runs/" + id + "/lesson-handoff", {}),
            ),
          ),
        )
      : [];
    const lessonDecisions = learningFeatures(trial.treatment ?? "legacy")
      .lessonSelection
      ? await Effect.runPromise(
          Effect.flatMap(ResearchStore, (store) =>
            Effect.promise(async () => {
              const results = (
                await Promise.all(
                  cycle.runIds.map((id) => store.lessonDecisions(userId, id)),
                )
              ).flat();
              return [...new Map(results.map((r) => [r.runId, r])).values()];
            }),
          ).pipe(Effect.provide(postgresRepositories(db.url))),
        )
      : trial.treatment === "phase05-shadow" ||
          trial.treatment === "phase06-shadow"
        ? await Effect.runPromise(
            Effect.gen(function* () {
              const store = yield* ResearchStore;
              const knowledge = yield* KnowledgeStore;
              const artifacts = yield* Effect.promise(async () => {
                const out = [];
                for (const id of cycle.runIds) {
                  if (!(await store.knowledgePackage(userId, id))) continue;
                  const artifact = await loadResearchArtifacts(
                    store,
                    userId,
                    id,
                  );
                  const objective = await store.runObjective(userId, id);
                  out.push({ ...artifact, objective, materials: [] });
                }
                return out;
              });
              if (!artifacts.length) return [];
              const prerequisites = yield* Effect.promise(() =>
                knowledge.prerequisites(userId),
              );
              return selectLesson(
                "shadow-evaluation",
                artifacts,
                {
                  context: lessonContext,
                  opportunities,
                  eligibleIds: opportunities.map((o) => o.id),
                  prerequisites,
                  evaluations: [],
                },
                {
                  runIds: artifacts.map((a) => a.run.id),
                  maxMinutes: minutes,
                  mode: "mastery",
                },
                new Date().toISOString(),
              ).decisions;
            }).pipe(Effect.provide(postgresRepositories(db.url))),
          )
        : [];
    if (learningFeatures(trial.treatment ?? "legacy").lessonSelection) {
      assert.ok(
        lessonHandoffs.every((h) => h.status === "blocked" && !("units" in h)),
        "Unreviewed material cannot yield learner units",
      );
    }
    const unassessedRuns = runs.filter(
      (run) =>
        !objectiveShadows.some(
          (item) => item.verdict.runId === run.investigation.run.id,
        ),
    ).length;
    replay.assertConsumed();
    assert.equal(
      unexpectedHttp,
      0,
      "No real HTTP requests in offline experiment",
    );
    if (advisor)
      advisor.observe(
        await runtime.runPromise(
          Effect.flatMap(ResearchAdvisor, (r) => r.usage()),
        ),
      );
    return {
      trial,
      objectiveShadows,
      ...diagnostics,
      lessonHandoffs,
      lessonDecisions,
      unassessedRuns,
      decisionTrace,
      durableInvestigatedVersions,
      documents,
      discovery,
      opportunities,
      cycle,
      runs,
      pool,
      ranking,
      questionPools,
      durations,
      elapsedMs: Math.round(end - start),
      outboundAttempts: replay.calls.length,
    };
  } finally {
    try {
      await app.close();
    } finally {
      try {
        await runtime.dispose();
      } finally {
        await db.close();
      }
    }
  }
}
