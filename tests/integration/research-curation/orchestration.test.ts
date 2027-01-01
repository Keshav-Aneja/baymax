import test from "node:test";
import assert from "node:assert/strict";
import {
  ResearchCycle,
  ResearchHandoff,
  ResearchEvaluation,
  RecordedResearchFeedback,
  ResearchCycleRequest,
} from "@baymax/contracts/research-curation";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { PostgresDatabase } from "../../../packages/persistence/src/postgres/database.service.ts";
import { PostgresResearchRepository } from "../../../packages/persistence/src/modules/research-curation/ranking.repository.ts";
test("full orchestrated Layer 3 workflow, critic handoff, budget, feedback, restart and stale source", async (t) => {
  const url = await isolatedDatabase(t);
  let runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  const otherRuntime = createRuntime(url),
    other = createServer(otherRuntime, {
      userId: "other",
      userToken: researchToken,
    });
  try {
    const budget = {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    };
    const run = await prepareResearch(app, budget);
    const request = ResearchCycleRequest.parse({
      id: "session-one",
      ranking: { mode: "mastery", maxRuns: 1, budget },
      runIds: [run.id],
      maxMinutes: 20,
    });
    // Simulate an interrupted coordinator: a durable cycle state exists after allocation.
    const at = new Date().toISOString();
    const db = new PostgresDatabase(url);
    try {
      const store = new PostgresResearchRepository(db.session, db);
      await store.saveCycle({
        id: request.id,
        userId: "u",
        profileVersion: run.profileVersion,
        request,
        status: "running",
        ranked: true,
        runIds: [run.id],
        results: [],
        metrics: {
          allocated: budget,
          used: {
            maxDocuments: 0,
            maxIterations: 0,
            maxTokens: 0,
            maxCostMicros: 0,
          },
          completedRuns: 0,
          blockedRuns: 0,
          reusedDocuments: 0,
          attributedClaims: 0,
          unresolvedClaims: 0,
          selectedAtoms: 0,
          qualifiedPackages: 0,
          elapsedMs: 0,
        },
        startedAt: at,
        updatedAt: at,
        retryable: true,
      });
    } finally {
      await db.close();
    }
    const result = await researchCall(app, "/research/cycles", request);
    assert.equal(result.statusCode, 200, result.body);
    const cycle = ResearchCycle.parse(result.json());
    assert.equal(cycle.status, "completed", JSON.stringify(cycle.results));
    assert.equal(cycle.metrics.completedRuns, 1);
    assert.ok(cycle.metrics.selectedAtoms > 0);
    assert.ok(
      cycle.metrics.used.maxDocuments <= budget.maxDocuments &&
        cycle.metrics.used.maxIterations <= budget.maxIterations,
    );
    assert.equal(cycle.metrics.used.maxTokens, 0);
    const handoff = ResearchHandoff.parse(
      (
        await researchCall(app, "/research/runs/" + run.id + "/handoff", {})
      ).json(),
    );
    assert.ok(handoff.ready, JSON.stringify(handoff.reasons));
    assert.equal(handoff.quality, "qualified");
    assert.ok(handoff.package);
    assert.equal(
      (await researchCall(other, "/research/runs/" + run.id + "/handoff", {}))
        .statusCode,
      404,
    );
    assert.equal(
      ResearchCycle.array().parse(
        (await researchCall(other, "/research/cycles")).json(),
      ).length,
      0,
    );
    assert.equal(
      RecordedResearchFeedback.parse(
        (
          await researchCall(app, "/research/feedback", {
            id: "fb",
            runId: run.id,
            kind: "too_long",
          })
        ).json(),
      ).kind,
      "too_long",
    );
    const evaluation = ResearchEvaluation.parse(
      (await researchCall(app, "/research/evaluation")).json(),
    );
    assert.equal(evaluation.feedbackCounts.too_long, 1);
    assert.equal(evaluation.completed, 1);
    assert.ok(evaluation.attributionCoverage > 0);
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(url);
    app = createServer(runtime, { userId: "u", userToken: researchToken });
    assert.deepEqual(
      ResearchCycle.parse(
        (await researchCall(app, "/research/cycles", request)).json(),
      ),
      cycle,
    );
    assert.equal(
      (
        await researchCall(app, "/research/cycles", {
          ...request,
          maxMinutes: 25,
        })
      ).statusCode,
      409,
    );
    const passage = handoff.package.sequence[0]?.passages[0];
    assert.ok(passage && passage.sourceIds[0]);
    assert.equal(
      (
        await researchCall(app, "/knowledge/imports", {
          sourceId: passage.sourceIds[0],
          document: {
            title: "Revised source",
            canonicalUrl: passage.canonicalUrl,
            type: "research_paper",
            description: "A changed source statement.",
          },
        })
      ).statusCode,
      201,
    );
    const stale = ResearchHandoff.parse(
      (
        await researchCall(app, "/research/runs/" + run.id + "/handoff", {})
      ).json(),
    );
    assert.equal(stale.ready, false);
    assert.equal(stale.package, undefined);
    assert.equal(stale.freshness.status, "needs_review");
    const maintenance = ResearchCycle.parse(
      (
        await researchCall(app, "/research/cycles", {
          id: "maintenance",
          mode: "continuous",
        })
      ).json(),
    );
    assert.equal(maintenance.status, "completed");
    assert.equal(maintenance.metrics.used.maxTokens, 0);
  } finally {
    await app.close();
    await runtime.dispose();
    await other.close();
    await otherRuntime.dispose();
  }
});

test("cycle allocations and concurrent ownership are bounded; a fresh cycle ranks then advances", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const budget = {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    };
    const run = await prepareResearch(app, budget);
    assert.equal(
      (await researchCall(app, "/research/runs/" + run.id + "/cancel", {}))
        .statusCode,
      200,
    );
    const input = {
      id: "fresh",
      ranking: { mode: "practical", maxRuns: 1, budget },
      maxMinutes: 20,
    };
    const at = new Date().toISOString();
    const db = new PostgresDatabase(url);
    try {
      const store = new PostgresResearchRepository(db.session, db);
      await store.claimCycleLease(
        "u",
        "other-cycle",
        "lease",
        at,
        new Date(Date.parse(at) + 60000).toISOString(),
      );
      assert.equal(
        (await researchCall(app, "/research/cycles", input)).statusCode,
        409,
      );
      await store.releaseCycleLease("u", "other-cycle", "lease");
    } finally {
      await db.close();
    }
    const result = await researchCall(app, "/research/cycles", input);
    assert.equal(result.statusCode, 200, result.body);
    const cycle = ResearchCycle.parse(result.json());
    assert.equal(cycle.status, "completed", JSON.stringify(cycle.results));
    assert.equal(cycle.runIds.length, 1);
    assert.notEqual(cycle.runIds[0], run.id);
    assert.ok(cycle.metrics.allocated.maxDocuments <= budget.maxDocuments);
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
