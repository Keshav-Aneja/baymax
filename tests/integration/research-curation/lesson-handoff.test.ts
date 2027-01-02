import assert from "node:assert/strict";
import test from "node:test";
import { Effect, Layer } from "effect";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  Source,
  ScholarlyResponse,
} from "@baymax/contracts/knowledge-opportunities";
import {
  EvidenceBundle,
  GapReport,
  KnowledgePackage,
  LessonHandoff,
  MemoryReport,
  RankingResult,
  ResearchHandoff,
  type ReviewedTeachingMaterial,
} from "@baymax/contracts/research-curation";
import { TeachingMaterials } from "@baymax/research-curation-engine/teaching-materials";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { selectLesson } from "@baymax/research-curation-engine/policies/lesson-selection";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { researchCall } from "../../support/research-curation/fixture.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";
import { approveFixture } from "../../support/learning-engine/lesson-fixture.ts";
import { loadResearchArtifacts } from "../../../packages/research-curation-engine/src/modules/curation/lesson-input.service.ts";
const at = "2027-01-01T00:00:00.000Z";
const userId = "benchmark-learner";
const token = "synthetic-benchmark-token-0000000000";
const agentToken = "synthetic-agent-token-00000000000000";
const description =
  "Cache memory is temporary storage for frequently used data. Cache memory limits concurrent requests because each active request occupies space.";
async function setup(
  objective: string,
  access: "public" | "private" = "private",
  publicationWarning = false,
) {
  const db = await createTestDatabase();
  const approved = new Map<string, ReviewedTeachingMaterial[]>();
  const replay = learningReplay("Cache memory", [], []);
  const provider = Layer.succeed(TeachingMaterials, {
    read: (owner, id, version) =>
      Effect.succeed(approved.get(owner + ":" + id + ":" + version) ?? []),
  });
  const runtime = createRuntime(
    db.url,
    undefined,
    publicationWarning
      ? async (input) => {
          assert.equal(new URL(String(input)).hostname, "api.crossref.org");
          return Response.json({
            message: {
              DOI: "10.1234/cache",
              title: ["Cache memory"],
              "updated-by": [
                {
                  type: "correction",
                  source: "publisher",
                  DOI: "10.1234/cache-correction",
                },
              ],
            },
          });
        }
      : undefined,
    replay.layer,
    publicationWarning
      ? {
          scholarlyCrossref: {
            authorized: true,
            dailyLimit: 2,
            monthlyLimit: 2,
          },
        }
      : {},
    undefined,
    "phase05",
    provider,
  );
  const app = createServer(runtime, { userId, userToken: token, agentToken });
  const call = (path: string, payload?: object) => request(app, path, payload);
  const repo = <A, E>(effect: Effect.Effect<A, E, ResearchStore>) =>
    Effect.runPromise(
      effect.pipe(Effect.provide(postgresRepositories(db.url))),
    );
  try {
    await call("/topics", {
      id: "cache",
      label: "Cache memory",
      kind: "concept",
      aliases: ["Cache storage"],
    });
    await call("/events", {
      id: "intent-only",
      occurredAt: at,
      type: "exploration.budget",
      percent: 0,
      editionSize: 10,
    });
    const context = LearnerContext.parse(await call("/context"));
    await call("/events", {
      id: "goal",
      occurredAt: at,
      type: "preferences.reviewed",
      expectedVersion: context.profile.version,
      changes: [
        {
          kind: "interest",
          topic: "cache",
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        { kind: "goal", topic: "cache", mode: "mastery", objective },
      ],
    });
    const source = Source.parse(
      await call("/knowledge/sources", {
        kind: "manual",
        name: "Lesson fixture",
        access,
      }),
    );
    const importVersion = (text: string) =>
      call("/knowledge/imports", {
        sourceId: source.id,
        document: {
          canonicalUrl: "https://fixture.invalid/cache-lesson",
          ...(publicationWarning ? { doi: "10.1234/cache" } : {}),
          title: "Cache memory",
          description: text,
          type: "article",
          access,
        },
      });
    await importVersion(description);
    await call("/knowledge/orchestration/run", {
      mode: "personalized",
      maxMinutes: 60,
      maxQueries: 10,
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
    const prefix = "/research/runs/" + run.id;
    await call(prefix + "/investigate", { useModel: false });
    const primary = EvidenceBundle.parse(
      await call(prefix + "/evidence", { useModel: false }),
    );
    await call(prefix + "/synthesis", { useModel: false });
    const gaps = GapReport.parse(
      await call(prefix + "/gaps", { maxFollowups: 1 }),
    );
    const plan = await repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.runObjective(userId, run.id)),
      ),
    );
    assert.ok(plan);
    const materials = approveFixture(userId, run.id, plan, [
      primary,
      ...gaps.gaps.flatMap((g) =>
        g.followup
          ? [
              g.status === "resolved"
                ? g.followup
                : { ...g.followup, atoms: [] },
            ]
          : [],
      ),
    ]);
    const key = userId + ":" + run.id + ":" + plan.planVersion;
    const close = async () => {
      await app.close();
      await runtime.dispose();
      await db.close();
    };
    replay.assertConsumed();
    return {
      db,
      app,
      runtime,
      call,
      repo,
      run,
      prefix,
      plan,
      materials,
      approved,
      key,
      close,
      importVersion,
    };
  } catch (error) {
    await app.close();
    await runtime.dispose();
    await db.close();
    throw error;
  }
}
test("complete reviewed lesson validates independently; changed checks and source versions withhold all v1/v2 content", async () => {
  const f = await setup("Define cache memory");
  try {
    assert.equal(f.materials.length, 1);
    f.approved.set(f.key, f.materials);
    const requestBody = { runIds: [f.run.id], maxMinutes: 6 };
    const both = await Promise.all([
      f.call("/research/curate", requestBody),
      f.call("/research/curate", requestBody),
    ]);
    const first = KnowledgePackage.parse(both[0]);
    assert.equal(first.quality, "qualified");
    assert.deepEqual(both[0], both[1]);
    const read = () =>
      f
        .call(f.prefix + "/lesson-handoff", {})
        .then((x) => LessonHandoff.parse(x));
    const ready = await read();
    assert.equal(ready.status, "ready");
    if (ready.status === "ready") assert.equal(ready.units.length, 1);
    assert.ok(!JSON.stringify(ready).includes("answerClaimIds"));
    const v1 = ResearchHandoff.parse(await f.call(f.prefix + "/handoff", {}));
    assert.equal(v1.ready, true);
    assert.equal(
      (await researchCall(f.app, f.prefix + "/lesson-handoff", {}, agentToken))
        .statusCode,
      403,
    );
    assert.equal(
      (
        await researchCall(
          f.app,
          f.prefix + "/lesson-handoff",
          { unexpected: true },
          token,
        )
      ).statusCode,
      400,
    );
    const otherRuntime = createRuntime(f.db.url);
    const other = createServer(otherRuntime, {
      userId: "another-owner",
      userToken: token,
    });
    try {
      assert.equal(
        (await researchCall(other, f.prefix + "/lesson-handoff", {}, token))
          .statusCode,
        404,
      );
    } finally {
      await other.close();
      await otherRuntime.dispose();
    }
    f.approved.delete(f.key);
    assert.equal((await read()).status, "blocked");
    assert.equal(
      KnowledgePackage.parse(await f.call(f.prefix + "/package")).sequence
        .length,
      0,
    );
    assert.equal(
      ResearchHandoff.parse(await f.call(f.prefix + "/handoff", {})).ready,
      false,
    );
    f.approved.set(f.key, f.materials);
    assert.equal((await read()).status, "ready");
    await f.importVersion(
      "Cache memory is temporary storage and has a revised capacity policy.",
    );
    assert.equal((await read()).status, "blocked");
    const staleV1 = ResearchHandoff.parse(
      await f.call(f.prefix + "/handoff", {}),
    );
    assert.equal(staleV1.ready, false);
    assert.equal(staleV1.package, undefined);
  } finally {
    await f.close();
  }
});
test("partial package is stored privately; all outward v1 paths and public memory are safe, with atomic rollback", async () => {
  const f = await setup(
    "Define cache memory and explain how cache memory limits concurrent requests",
    "public",
  );
  try {
    assert.equal(f.materials.length, 2);
    f.approved.set(f.key, f.materials);
    const artifacts = await f.repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => loadResearchArtifacts(s, userId, f.run.id)),
      ),
    );
    const context = LearnerContext.parse(await f.call("/context"));
    const selected = selectLesson(
      "injected-test-package",
      [{ ...artifacts, objective: f.plan, materials: f.materials }],
      {
        context,
        opportunities: [f.run.opportunity],
        eligibleIds: [f.run.opportunity.id],
        prerequisites: [],
        evaluations: [],
      },
      { runIds: [f.run.id], maxMinutes: 2, mode: "mastery" },
      at,
    );
    await assert.rejects(
      f.repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.tryPromise(() =>
            s.transaction(async (tx) => {
              await tx.saveKnowledgePackage(selected.package);
              await tx.saveLessonDecisions(
                selected.package,
                selected.decisions,
              );
              throw new Error(
                "Injected failure after package and decision write",
              );
            }),
          ),
        ),
      ),
    );
    assert.equal(
      await f.repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.knowledgePackage(userId, f.run.id)),
        ),
      ),
      undefined,
    );
    assert.deepEqual(
      await f.repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.lessonDecisions(userId, f.run.id)),
        ),
      ),
      [],
    );
    const requestBody = { runIds: [f.run.id], maxMinutes: 2 };
    const created = KnowledgePackage.parse(
      await f.call("/research/curate", requestBody),
    );
    assert.equal(created.quality, "blocked");
    assert.deepEqual(created.sequence, []);
    assert.deepEqual(created.takeaways, []);
    const internal = await f.repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.knowledgePackage(userId, f.run.id)),
      ),
    );
    assert.ok(internal);
    assert.equal(internal.sequence.length, 1);
    const lesson = LessonHandoff.parse(
      await f.call(f.prefix + "/lesson-handoff", {}),
    );
    assert.equal(lesson.status, "partial");
    if (lesson.status === "partial") {
      assert.equal(lesson.units.length, 1);
      assert.ok(lesson.gaps.length);
    }
    assert.equal(
      KnowledgePackage.parse(await f.call(f.prefix + "/package")).sequence
        .length,
      0,
    );
    assert.equal(
      KnowledgePackage.parse(await f.call("/research/curate", requestBody))
        .sequence.length,
      0,
    );
    const v1 = ResearchHandoff.parse(await f.call(f.prefix + "/handoff", {}));
    assert.equal(v1.ready, false);
    assert.equal(v1.package, undefined);
    assert.equal(
      MemoryReport.parse(
        await f.call("/research/memory/search", {
          query: "Cache memory",
          limit: 10,
        }),
      ).publicCount,
      0,
    );
    const state = LearnerContext.parse(await f.call("/context"));
    await f.call("/events", {
      id: "new-goal",
      occurredAt: at,
      type: "preferences.reviewed",
      expectedVersion: state.profile.version,
      changes: [
        {
          kind: "goal",
          topic: "cache",
          mode: "mastery",
          objective: "Define cache storage",
        },
      ],
    });
    assert.equal(
      LessonHandoff.parse(await f.call(f.prefix + "/lesson-handoff", {}))
        .status,
      "blocked",
    );
    const rolled = createRuntime(f.db.url);
    const old = createServer(rolled, { userId, userToken: token });
    try {
      const hand = ResearchHandoff.parse(
        await request(old, f.prefix + "/handoff", {}),
      );
      assert.equal(hand.ready, false);
      assert.equal(hand.package, undefined);
    } finally {
      await old.close();
      await rolled.dispose();
    }
  } finally {
    await f.close();
  }
});
test("no approved check cannot yield a learner session", async () => {
  const f = await setup("Define cache memory");
  try {
    // Deliberately leave provider empty. The research artifacts remain useful to inspect.
    const result = KnowledgePackage.parse(
      await f.call("/research/curate", { runIds: [f.run.id], maxMinutes: 6 }),
    );
    assert.equal(result.quality, "blocked");
    const lesson = LessonHandoff.parse(
      await f.call(f.prefix + "/lesson-handoff", {}),
    );
    assert.equal(lesson.status, "blocked");
    if (lesson.status === "blocked") assert.equal(lesson.reason, "no-check");
    const decisions = await f.repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.lessonDecisions(userId, f.run.id)),
      ),
    );
    assert.equal(decisions[0]?.research.facets[0]?.state, "supported");
    assert.equal(decisions[0]?.delivery.facets[0]?.state, "missing");
  } finally {
    await f.close();
  }
});

test("one declined run in a mixed session prevents the entire binary handoff from leaking reviewed content", async () => {
  const db = await createTestDatabase();
  const approved = new Map<string, ReviewedTeachingMaterial[]>();
  const replay = learningReplay("Cache memory", [], []);
  const provider = Layer.succeed(TeachingMaterials, {
    read: (owner, id, version) =>
      Effect.succeed(approved.get(owner + ":" + id + ":" + version) ?? []),
  });
  const runtime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    undefined,
    "phase05",
    provider,
  );
  const app = createServer(runtime, { userId, userToken: token });
  const call = (path: string, payload?: object) => request(app, path, payload);
  const repo = <A, E>(effect: Effect.Effect<A, E, ResearchStore>) =>
    Effect.runPromise(
      effect.pipe(Effect.provide(postgresRepositories(db.url))),
    );
  try {
    await call("/topics", {
      id: "cache",
      label: "Cache memory",
      kind: "concept",
      aliases: [],
    });
    await call("/topics", {
      id: "queue",
      label: "Queue",
      kind: "concept",
      aliases: [],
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
      id: "goals",
      type: "preferences.reviewed",
      occurredAt: at,
      expectedVersion: context.profile.version,
      changes: ["cache", "queue"].flatMap((topic) => [
        {
          kind: "interest",
          topic,
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        {
          kind: "goal",
          topic,
          mode: "mastery",
          objective: topic === "cache" ? "Define cache memory" : "Define queue",
        },
      ]),
    });
    const source = Source.parse(
      await call("/knowledge/sources", {
        kind: "manual",
        name: "Mixed fixture",
        access: "public",
      }),
    );
    for (const [name, text] of [
      ["Cache memory", description],
      [
        "Queue",
        "A queue is a data structure that orders items for processing.",
      ],
    ] as const)
      await call("/knowledge/imports", {
        sourceId: source.id,
        document: {
          canonicalUrl:
            "https://fixture.invalid/mixed-" +
            name.toLowerCase().replace(" ", "-"),
          title: name,
          description: text,
          type: "article",
          access: "public",
        },
      });
    await call("/knowledge/orchestration/run", {
      mode: "personalized",
      maxMinutes: 60,
      maxQueries: 10,
      maxExternalQueries: 0,
      useModel: false,
    });
    const ranks = RankingResult.parse(
      await call("/research/rank", {
        mode: "mastery",
        maxRuns: 2,
        budget: {
          maxDocuments: 25,
          maxIterations: 8,
          maxTokens: 0,
          maxCostMicros: 0,
        },
      }),
    );
    assert.equal(ranks.runs.length, 2);
    for (const run of ranks.runs) {
      const prefix = "/research/runs/" + run.id;
      await call(prefix + "/investigate", {});
      const evidence = EvidenceBundle.parse(
        await call(prefix + "/evidence", {}),
      );
      await call(prefix + "/synthesis", {});
      const gaps = GapReport.parse(
        await call(prefix + "/gaps", { maxFollowups: 0 }),
      );
      const plan = await repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.runObjective(userId, run.id)),
        ),
      );
      assert.ok(plan);
      if (run.opportunity.topicIds.includes("cache"))
        approved.set(
          userId + ":" + run.id + ":" + plan.planVersion,
          approveFixture(userId, run.id, plan, [
            evidence,
            ...gaps.gaps.flatMap((g) => (g.followup ? [g.followup] : [])),
          ]),
        );
    }
    const created = KnowledgePackage.parse(
      await call("/research/curate", {
        runIds: ranks.runs.map((r) => r.id),
        maxMinutes: 10,
      }),
    );
    assert.equal(created.sequence.length, 0);
    assert.equal(created.quality, "blocked");
    const cache = ranks.runs.find((r) =>
      r.opportunity.topicIds.includes("cache"),
    );
    assert.ok(cache);
    const queue = ranks.runs.find((r) =>
      r.opportunity.topicIds.includes("queue"),
    );
    assert.ok(queue);
    const readyPart = LessonHandoff.parse(
      await call("/research/runs/" + cache.id + "/lesson-handoff", {}),
    );
    assert.equal(readyPart.status, "partial");
    assert.equal(readyPart.sessionRuns.length, 2);
    assert.equal(
      LessonHandoff.parse(
        await call("/research/runs/" + queue.id + "/lesson-handoff", {}),
      ).status,
      "blocked",
    );
    assert.equal(
      ResearchHandoff.parse(
        await call("/research/runs/" + cache.id + "/handoff", {}),
      ).ready,
      false,
    );
    assert.deepEqual(
      MemoryReport.parse(
        await call("/research/memory/search", {
          query: "Cache memory",
          limit: 10,
        }),
      ).entries,
      [],
    );
    replay.assertConsumed();
  } finally {
    await app.close();
    await runtime.dispose();
    await db.close();
  }
});

test("publication integrity notice invalidates a previously ready reviewed package without overwriting historical evidence", async () => {
  const f = await setup("Define cache memory", "private", true);
  try {
    f.approved.set(f.key, f.materials);
    const pkg = KnowledgePackage.parse(
      await f.call("/research/curate", { runIds: [f.run.id], maxMinutes: 6 }),
    );
    assert.equal(pkg.quality, "qualified");
    assert.equal(
      LessonHandoff.parse(await f.call(f.prefix + "/lesson-handoff", {}))
        .status,
      "ready",
    );
    const notice = ScholarlyResponse.parse(
      await f.call("/knowledge/scholarly/execute", {
        kind: "status",
        doi: "10.1234/cache",
        consent: true,
      }),
    );
    assert.equal(notice.status, "succeeded");
    assert.equal(
      LessonHandoff.parse(await f.call(f.prefix + "/lesson-handoff", {}))
        .status,
      "blocked",
    );
    const hand = ResearchHandoff.parse(await f.call(f.prefix + "/handoff", {}));
    assert.equal(hand.ready, false);
    assert.equal(hand.package, undefined);
    const saved = await f.repo(
      Effect.flatMap(ResearchStore, (s) =>
        Effect.promise(() => s.knowledgePackage(userId, f.run.id)),
      ),
    );
    assert.deepEqual(saved, pkg);
  } finally {
    await f.close();
  }
});
