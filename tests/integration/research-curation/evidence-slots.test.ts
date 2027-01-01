import assert from "node:assert/strict";
import test from "node:test";
import { learningCases } from "../../support/research-evaluation/learning-cases.ts";
import { runLearningCase } from "../../support/research-evaluation/learning.runner.ts";
import { scoreLearning } from "../../support/research-evaluation/learning.scoring.ts";

const trial = {
  arm: "seed-plus-both" as const,
  minutes: 60,
  reverse: false,
  requestKey: "learning-cycle",
  intentOnly: false,
};
test("evidence-only candidate and research treatment preserve leads but deny their evidence slots", async () => {
  const scenario = learningCases.find((c) => c.input.id === "quarks");
  assert.ok(scenario);
  const { input, rubric } = scenario;
  const baseline = scoreLearning(
    input,
    rubric,
    await runLearningCase(input, trial),
  );
  const observed = await runLearningCase(input, {
    ...trial,
    treatment: "phase02",
  });
  const candidate = scoreLearning(input, rubric, observed);
  assert.equal(candidate.metadataOnly, baseline.metadataOnly);
  assert.ok(baseline.initialLeadSlots > 0);
  assert.equal(candidate.initialLeadSlots, 0);
  assert.equal(candidate.replayRequests, 2);
  assert.ok(candidate.ranking.length > 0);
  assert.ok(candidate.questions.every((q) => q.reserved <= 3));
  assert.ok(candidate.used.maxDocuments <= candidate.allocated.maxDocuments);
  assert.ok(candidate.used.maxIterations <= candidate.allocated.maxIterations);
  assert.equal(candidate.citations.numerator, candidate.citations.denominator);
  assert.equal(
    candidate.used.maxDocuments,
    candidate.durableInvestigatedVersions,
  );
  assert.ok(
    candidate.trace.every(
      (d) => !d.lead || (!d.slots && !d.deliveredOffsets.length),
    ),
  );
});

import { Effect } from "effect";
import {
  Document,
  DiscoveryMatch,
  DiscoveryRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { RankingResult } from "@baymax/contracts/research-curation";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";

test("bounded SQL evidence pool refills behind more than 25 leads, and ledger settlement rolls back and survives restart", async () => {
  const db = await createTestDatabase();
  const replay = learningReplay("quarks", [], []);
  const token = "synthetic-benchmark-token-0000000000";
  let runtime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    undefined,
    "phase02",
  );
  const otherRuntime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
  );
  let app = createServer(runtime, {
    userId: "benchmark-learner",
    userToken: token,
  });
  const other = createServer(otherRuntime, {
    userId: "benchmark-other",
    userToken: token,
  });
  const call = (path: string, payload?: object) => request(app, path, payload);
  const seed = async (target: typeof app, id: string, description?: string) => {
    const source = Source.parse(
      await request(target, "/knowledge/sources", {
        kind: "manual",
        name: "Synthetic " + id,
        access: "private",
      }),
    );
    await request(target, "/knowledge/imports", {
      sourceId: source.id,
      document: {
        canonicalUrl: "https://fixture.invalid/" + id,
        title: "Understanding quarks " + id,
        type: "article",
        access: "private",
        ...(description ? { description } : {}),
      },
    });
    const docs = Document.array().parse(
      await request(target, "/knowledge/documents"),
    );
    const doc = docs.find((d) => d.content.canonicalUrl.endsWith("/" + id));
    assert.ok(doc);
    return doc;
  };
  try {
    await call("/topics", {
      id: "q",
      label: "Understanding quarks",
      kind: "concept",
      aliases: ["quarks"],
    });
    const context = LearnerContext.parse(await call("/context"));
    await call("/events", {
      id: "goal",
      type: "preferences.reviewed",
      occurredAt: "2027-01-01T00:00:00.000Z",
      expectedVersion: context.profile.version,
      changes: [
        {
          kind: "interest",
          topic: "q",
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        {
          kind: "goal",
          topic: "q",
          objective: "Explain quarks",
          mode: "mastery",
        },
      ],
    });
    const good = await seed(
      app,
      "foundation",
      "Quarks are fundamental particles.",
    );
    const hidden = await seed(
      other,
      "other",
      "Quarks are fundamental particles.",
    );
    for (let i = 0; i < 30; i++) await seed(app, "lead-" + i);
    const raw = DiscoveryMatch.array().parse(
      await call("/knowledge/discovery/search", {
        query: "Understanding quarks",
        limit: 25,
      }),
    );
    assert.ok(raw.some((r) => !r.document.content.description));
    const discovery = DiscoveryRun.parse(
      await call("/knowledge/orchestration/run", {
        mode: "personalized",
        maxMinutes: 60,
        maxQueries: 10,
        maxExternalQueries: 0,
        useModel: false,
      }),
    );
    assert.ok(discovery.metrics.qualified > 0);
    const ranking = RankingResult.parse(
      await call("/research/rank", {
        mode: "mastery",
        maxRuns: 1,
        budget: {
          maxDocuments: 25,
          maxIterations: 8,
          maxTokens: 0,
          maxCostMicros: 0,
        },
      }),
    );
    const run = ranking.runs[0];
    assert.ok(run);
    assert.ok(
      run.opportunity.candidates.every((c) => c.documentId === good.id),
    );
    const version = { documentId: good.id, documentVersion: good.version };
    const denied = { documentId: hidden.id, documentVersion: hidden.version };
    const persisted = <A, E>(effect: Effect.Effect<A, E, ResearchStore>) =>
      Effect.runPromise(
        effect.pipe(Effect.provide(postgresRepositories(db.url))),
      );
    const ledger = () =>
      persisted(
        Effect.flatMap(ResearchStore, (repo) =>
          Effect.promise(() => repo.investigatedVersions(run.userId, run.id)),
        ),
      );
    await assert.rejects(
      persisted(
        Effect.flatMap(ResearchStore, (repo) =>
          Effect.tryPromise(() =>
            repo.transaction(async (tx) => {
              assert.equal(
                await tx.recordInvestigatedVersion(run.userId, run.id, version),
                true,
              );
              await tx.recordInvestigatedVersion(run.userId, run.id, denied);
            }),
          ),
        ),
      ),
    );
    assert.deepEqual(await ledger(), []);
    await persisted(
      Effect.flatMap(ResearchStore, (repo) =>
        Effect.promise(() =>
          repo.transaction(async (tx) => {
            assert.equal(
              await tx.recordInvestigatedVersion(run.userId, run.id, version),
              true,
            );
            assert.equal(
              await tx.recordInvestigatedVersion(run.userId, run.id, version),
              false,
            );
          }),
        ),
      ),
    );
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(
      db.url,
      undefined,
      undefined,
      replay.layer,
      {},
      undefined,
      "phase02",
    );
    app = createServer(runtime, {
      userId: "benchmark-learner",
      userToken: token,
    });
    assert.deepEqual(await ledger(), [version]);
    replay.assertConsumed();
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    await db.close();
  }
});
