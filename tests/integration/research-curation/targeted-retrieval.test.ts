import assert from "node:assert/strict";
import test from "node:test";
import { Effect } from "effect";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  DiscoveryRun,
  Document,
  Source,
  validSearchGroups,
} from "@baymax/contracts/knowledge-opportunities";
import {
  CriterionAction,
  GapReport,
  ResearchBrief,
  RankingResult,
  ResearchGap,
} from "@baymax/contracts/research-curation";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import { synthesize } from "@baymax/research-curation-engine/policies/synthesis";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";
import { runLearningCase } from "../../support/research-evaluation/learning.runner.ts";
import { CaseInput } from "../../support/research-evaluation/learning.validators.ts";
const at = "2027-01-01T00:00:00.000Z";
const userId = "benchmark-learner";
test("bounded real targeted retrieval preserves the same group and finds an independently authored mechanism", async () => {
  const input = CaseInput.parse({
    id: "targeted-cache",
    topic: "Cache memory",
    aliases: ["Cache storage"],
    goal: "Explain how cache memory limits concurrent requests",
    seeds: [
      {
        id: "mention",
        title: "Cache memory",
        text: "Cache memory is reused across requests.",
      },
      {
        id: "unrelated",
        title: "Advanced cache memory analysis",
        text: "We analyze a mathematical model of cache memory.",
      },
      {
        id: "answer",
        title: "A practical capacity explanation",
        text: "Cache memory limits concurrent requests because each request occupies memory.",
      },
    ],
    leads: [],
    papers: [],
  });
  for (const reverse of [false, true]) {
    const obs = await runLearningCase(input, {
      arm: "seed",
      minutes: 60,
      reverse,
      requestKey: "targeted-cache",
      intentOnly: true,
      treatment: "phase04",
    });
    assert.equal(obs.searchGroups.length, 1);
    const group = obs.searchGroups[0];
    assert.ok(group);
    const result = obs.runs[0];
    assert.ok(result);
    const question = result.investigation.brief?.plan.questions.find(
      (q) => q.id === group.id,
    );
    assert.equal(question?.query, group.primary);
    const targeted = result.investigation.results.find(
      (q) => q.questionId === group.id,
    );
    assert.ok(
      targeted?.documents.some((d) =>
        d.document.content.description?.includes("because each request"),
      ),
    );
    assert.equal(
      obs.objectiveShadows[0]?.verdict.research.facets[0]?.state,
      "supported",
    );
    assert.ok(
      obs.discovery.metrics.queries + obs.discovery.metrics.externalQueries <=
        10,
    );
  }
});
test("private groups and repair reservations are scoped and settlement rollback is atomic", async () => {
  const db = await createTestDatabase();
  const replay = learningReplay("Cache memory", [], []);
  const runtime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    undefined,
    "phase04",
  );
  const app = createServer(runtime, {
    userId,
    userToken: "synthetic-benchmark-token-0000000000",
  });
  const call = (path: string, payload?: object) => request(app, path, payload);
  const repo = <A, E>(e: Effect.Effect<A, E, ResearchStore>) =>
    Effect.runPromise(e.pipe(Effect.provide(postgresRepositories(db.url))));
  try {
    await call("/topics", {
      id: "cache",
      label: "Cache memory",
      kind: "concept",
      aliases: ["Cache storage"],
    });
    await call("/events", {
      id: "intent-only",
      type: "exploration.budget",
      occurredAt: at,
      percent: 0,
      editionSize: 10,
    });
    const context = LearnerContext.parse(await call("/context"));
    await call("/events", {
      id: "goal",
      type: "preferences.reviewed",
      occurredAt: at,
      expectedVersion: context.profile.version,
      changes: [
        {
          kind: "interest",
          topic: "cache",
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        {
          kind: "goal",
          topic: "cache",
          mode: "mastery",
          objective: "Explain how cache memory limits concurrent requests",
        },
      ],
    });
    const zero = DiscoveryRun.parse(
      await call("/knowledge/orchestration/run", {
        mode: "personalized",
        maxQueries: 0,
        maxExternalQueries: 0,
        useModel: false,
      }),
    );
    assert.equal(zero.metrics.queries, 0);
    assert.equal(zero.metrics.externalQueries, 0);
    const source = Source.parse(
      await call("/knowledge/sources", {
        kind: "manual",
        name: "Fixture",
        access: "private",
      }),
    );
    await call("/knowledge/imports", {
      sourceId: source.id,
      document: {
        canonicalUrl: "https://fixture.invalid/cache",
        title: "Cache memory",
        description: "Cache memory is reused in processing.",
        type: "article",
        access: "private",
      },
    });
    await call("/knowledge/orchestration/run", {
      mode: "personalized",
      maxMinutes: 60,
      maxQueries: 8,
      maxExternalQueries: 0,
      useModel: false,
    });
    const ranked = RankingResult.parse(
      await call("/research/rank", {
        mode: "mastery",
        maxRuns: 1,
        budget: {
          maxDocuments: 12,
          maxIterations: 5,
          maxTokens: 0,
          maxCostMicros: 0,
        },
      }),
    );
    const run = ranked.runs[0];
    assert.ok(run);
    const plan = await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.runObjective(userId, run.id)),
      ),
    );
    assert.ok(plan);
    const groups = await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.searchGroups(userId, run.id)),
      ),
    );
    assert.ok(validSearchGroups(plan, groups));
    assert.equal(groups.length, 1);
    const group = groups[0];
    assert.ok(group);
    assert.deepEqual(
      await repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.searchGroups("other", run.id)),
        ),
      ),
      [],
    );
    await assert.rejects(
      repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.tryPromise(() =>
            s.transaction((tx) =>
              tx.saveSearchGroups(userId, run.id, [
                { ...group, primary: "unrelated query" },
              ]),
            ),
          ),
        ),
      ),
    );
    const original = Document.array().parse(
      await call("/knowledge/documents"),
    )[0];
    assert.ok(original);
    const originalVersion = {
      documentId: original.id,
      documentVersion: original.version,
    };
    const criterion = group.criterionIds[0];
    assert.ok(criterion);
    const gap = ResearchGap.parse({
      id: "test-gap",
      userId,
      runId: run.id,
      type: "mechanism",
      question: "Required relationship",
      query: group.primary,
      claimIds: [],
      importance: 1,
      estimatedInformationGain: 1,
      estimatedCost: 1,
      priority: 1,
      blocking: false,
      retrievable: true,
      status: "investigating",
      documentLimit: 1,
      updatedAt: at,
    });
    const action = CriterionAction.parse({
      gapId: gap.id,
      ordinal: 1,
      groupId: group.id,
      planVersion: plan.planVersion,
      criterionId: criterion,
      actionKey: "action",
      strategy: "primary",
      query: group.primary,
      visitedVersions: [originalVersion],
      before: "uncertain",
      chargedUnits: 0,
      gain: 0,
      status: "reserved",
    });
    await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.tryPromise(() =>
          s.transaction(async (tx) => {
            await tx.saveGap(gap);
            await tx.saveCriterionAction(userId, run.id, action);
          }),
        ),
      ),
    );
    const readActions = () =>
      repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.criterionActions(userId, run.id)),
        ),
      );
    assert.deepEqual(await readActions(), [action]);
    await assert.rejects(
      repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.tryPromise(() =>
            s.transaction(async (tx) => {
              await tx.saveGap({ ...gap, status: "unresolvable" });
              await tx.saveCriterionAction(userId, run.id, {
                ...action,
                status: "settled",
                after: "missing",
                stopDetail: "zero-criterion-gain",
              });
              throw new Error("Injected settlement failure");
            }),
          ),
        ),
      ),
    );
    assert.deepEqual(await readActions(), [action]);
    const persisted = await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.gaps(userId, run.id)),
      ),
    );
    assert.equal(persisted[0]?.status, "investigating");
    // Restore a deliberately interrupted, already reserved run. The initial
    // source has a topical reuse claim but not the requested capacity mechanism.
    const priorDocument = {
      document: original,
      sourceIds: [source.id],
      score: 0.8,
    };
    const passages = extractPassages([priorDocument]);
    const evidence = buildEvidence(
      run,
      passages,
      extractClaims(passages),
      "deterministic",
      [],
      at,
    );
    const latestContext = LearnerContext.parse(await call("/context"));
    const pre = ranked.batch.decisions.find(
      (d) => d.opportunityId === run.opportunity.id,
    );
    assert.ok(pre);
    const synthesis = synthesize(
      run,
      evidence,
      latestContext.topics,
      pre,
      at,
      ranked.batch.request,
    );
    const brief = ResearchBrief.parse({
      userId,
      runId: run.id,
      opportunityId: run.opportunity.id,
      profileVersion: run.profileVersion,
      objective: "Explain how cache memory limits concurrent requests",
      knownConceptIds: [],
      targetConceptIds: ["cache"],
      preferredSourceTypes: ["article"],
      depth: run.depth,
      budget: run.budget,
      planner: "deterministic",
      createdAt: at,
      plan: {
        questions: [
          {
            id: group.id,
            question: gap.question,
            query: group.primary,
            dependsOn: [],
          },
        ],
        completionCriteria: ["Original criterion support"],
      },
    });
    await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.tryPromise(() =>
          s.transaction(async (tx) => {
            await tx.recordInvestigatedVersion(userId, run.id, originalVersion);
            await tx.saveBrief(brief);
            await tx.saveQuestionResult({
              userId,
              runId: run.id,
              questionId: group.id,
              status: "retrieved",
              documentLimit: 1,
              documents: [priorDocument],
              updatedAt: at,
            });
            await tx.saveEvidenceBundle(evidence);
            await tx.saveSynthesis(synthesis);
            assert.ok(
              await tx.updateRun(
                {
                  ...run,
                  status: "checking_gaps",
                  usage: { ...run.usage, maxDocuments: 2, maxIterations: 2 },
                },
                run.status,
              ),
            );
          }),
        ),
      ),
    );
    await call("/knowledge/imports", {
      sourceId: source.id,
      document: {
        canonicalUrl: "https://fixture.invalid/capacity-answer",
        title: "Capacity explanation",
        description:
          "Cache memory limits concurrent requests because each request consumes memory.",
        type: "article",
        access: "private",
      },
    });
    const report = GapReport.parse(
      await call("/research/runs/" + run.id + "/gaps", {
        maxFollowups: 1,
        minimumPriority: 0.2,
      }),
    );
    assert.equal(report.gaps.find((g) => g.id === gap.id)?.status, "resolved");
    const actions = await readActions();
    assert.equal(actions.length, 1);
    assert.equal(actions[0]?.gain, 1);
    assert.equal(actions[0]?.chargedUnits, 1);
    assert.equal(actions[0]?.status, "settled");
    const ledger = await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.investigatedVersions(userId, run.id)),
      ),
    );
    assert.equal(ledger.length, 2);
    assert.deepEqual(
      GapReport.parse(
        await call("/research/runs/" + run.id + "/gaps", {
          maxFollowups: 1,
          minimumPriority: 0.2,
        }),
      ),
      report,
    );
    replay.assertConsumed();
  } finally {
    await app.close();
    await runtime.dispose();
    await db.close();
  }
});
