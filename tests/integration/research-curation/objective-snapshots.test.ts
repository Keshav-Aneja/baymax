import test from "node:test";
import assert from "node:assert/strict";
import { CaseInput } from "../../support/research-evaluation/learning.validators.ts";
import { learningCases } from "../../support/research-evaluation/learning-cases.ts";
import { runLearningCase } from "../../support/research-evaluation/learning.runner.ts";
const trial = {
  arm: "seed" as const,
  treatment: "phase03" as const,
  minutes: 60,
  reverse: false,
  requestKey: "learning-cycle",
  intentOnly: true,
};
const input = (text: string) =>
  CaseInput.parse({
    id: "quarks",
    topic: "Understanding quarks",
    aliases: ["quarks", "quark"],
    goal: "Define quarks",
    seeds: [{ id: "fixture", title: "Particle physics", text }],
    leads: [],
    papers: [],
  });
test("real candidate pipeline pins immutable objective and shadows exact definition as complete; wrong-level evidence stays incomplete", async () => {
  const positive = await runLearningCase(
    input("Quarks are fundamental particles."),
    trial,
  );
  assert.equal(positive.objectiveShadows.length, 1);
  const shadow = positive.objectiveShadows[0];
  assert.ok(shadow);
  assert.equal(shadow.plan.sessionFacetIds.length, 1);
  assert.equal(shadow.verdict.status, "complete");
  assert.equal(positive.unassessedRuns, 0);
  const advanced = await runLearningCase(
    input("The paper compares quark mixing matrices under a flavor symmetry."),
    trial,
  );
  const falseReady = advanced.objectiveShadows[0];
  assert.ok(falseReady);
  assert.notEqual(falseReady.verdict.status, "complete");
  assert.equal(
    falseReady.verdict.delivery.facets[0]?.state === "supported",
    false,
  );
});
test("no opportunity retains an unsatisfied objective without fabricating a run", async () => {
  const scenario = learningCases.find((c) => c.input.id === "verification");
  assert.ok(scenario);
  const observation = await runLearningCase(scenario.input, {
    ...trial,
    arm: "cold-gateway",
  });
  assert.equal(observation.cycle.runIds.length, 0);
  assert.ok(observation.objectiveShadows.length > 0);
  assert.ok(
    observation.objectiveShadows.every(
      (s) =>
        s.verdict.runId === undefined && s.verdict.reasons.includes("no-run"),
    ),
  );
});

import { Effect } from "effect";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  LearningPlan,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { RankingResult } from "@baymax/contracts/research-curation";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { KnowledgeStore } from "@baymax/knowledge-opportunity-engine/ports";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";

test("objective snapshots are scoped, immutable, idempotent, and cannot be rebound to a newer plan", async () => {
  const db = await createTestDatabase();
  const replay = learningReplay("quarks", [], []);
  const runtime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    undefined,
    "phase03",
  );
  const userId = "benchmark-learner";
  const app = createServer(runtime, {
    userId,
    userToken: "synthetic-benchmark-token-0000000000",
  });
  const call = (path: string, payload?: object) => request(app, path, payload);
  const repo = <A, E>(
    effect: Effect.Effect<A, E, KnowledgeStore | ResearchStore>,
  ) =>
    Effect.runPromise(
      effect.pipe(Effect.provide(postgresRepositories(db.url))),
    );
  const at = "2027-01-01T00:00:00.000Z";
  const setGoal = async (id: string, objective: string) => {
    const context = LearnerContext.parse(await call("/context"));
    await call("/events", {
      id,
      occurredAt: at,
      type: "preferences.reviewed",
      expectedVersion: context.profile.version,
      changes: [
        {
          kind: "interest",
          topic: "q",
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        { kind: "goal", topic: "q", mode: "mastery", objective },
      ],
    });
  };
  const plans = (owner: string, ids: string[]) =>
    repo(
      Effect.flatMap(KnowledgeStore, (s) =>
        Effect.promise(() => s.objectivePlans(owner, ids)),
      ),
    );
  try {
    await call("/topics", {
      id: "q",
      label: "Quarks",
      kind: "concept",
      aliases: ["quark"],
    });
    await call("/events", {
      id: "only-intent",
      type: "exploration.budget",
      occurredAt: at,
      percent: 0,
      editionSize: 10,
    });
    await setGoal("goal-1", "Define quarks");
    const first = LearningPlan.parse(
      await call("/knowledge/learning/plan", { maxMinutes: 60, maxIntents: 5 }),
    );
    const replayed = LearningPlan.parse(
      await call("/knowledge/learning/plan", { maxMinutes: 60, maxIntents: 5 }),
    );
    assert.deepEqual(first, replayed);
    const initial = await plans(
      userId,
      first.intents.map((i) => i.id),
    );
    assert.equal(initial.length, 1);
    const original = initial[0];
    assert.ok(original);
    assert.deepEqual(await plans("benchmark-other", [original.intentId]), []);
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
        canonicalUrl: "https://fixture.invalid/definition",
        title: "Quarks",
        description: "Quarks are fundamental particles.",
        type: "article",
        access: "private",
      },
    });
    await call("/knowledge/orchestration/run", {
      mode: "personalized",
      maxMinutes: 60,
      maxQueries: 10,
      maxExternalQueries: 0,
      useModel: false,
    });
    const result = RankingResult.parse(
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
    const run = result.runs[0];
    assert.ok(run);
    const binding = () =>
      repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.promise(() => s.runObjective(userId, run.id)),
        ),
      );
    assert.deepEqual(await binding(), original);
    await setGoal("goal-2", "Define color charge");
    const next = LearningPlan.parse(
      await call("/knowledge/learning/plan", { maxMinutes: 60, maxIntents: 5 }),
    );
    const snapshots = await plans(
      userId,
      next.intents.map((i) => i.id),
    );
    const newer = snapshots.find((p) => p.intentId !== original.intentId);
    assert.ok(newer);
    await assert.rejects(
      repo(
        Effect.flatMap(ResearchStore, (s) =>
          Effect.tryPromise(() =>
            s.transaction((tx) => tx.bindRunObjective(userId, run.id, newer)),
          ),
        ),
      ),
    );
    assert.deepEqual(await binding(), original);
    await assert.rejects(
      repo(
        Effect.flatMap(KnowledgeStore, (s) =>
          Effect.tryPromise(() =>
            s.transaction((tx) =>
              tx.saveObjectivePlan(userId, first.id, {
                ...original,
                planVersion: "different-version",
              }),
            ),
          ),
        ),
      ),
    );
    assert.deepEqual(await plans(userId, [original.intentId]), [original]);
    replay.assertConsumed();
  } finally {
    await app.close();
    await runtime.dispose();
    await db.close();
  }
});
