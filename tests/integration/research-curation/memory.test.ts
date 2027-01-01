import test from "node:test";
import assert from "node:assert/strict";
import {
  KnowledgePackage,
  MemoryReport,
  PackageFreshness,
  RankingResult,
  Investigation,
} from "@baymax/contracts/research-curation";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("cumulative memory reuses current source evidence; revised versions invalidate packages; private research stays isolated", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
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
    const prefix = "/research/runs/" + run.id;
    for (const step of ["investigate", "evidence", "synthesis", "gaps"]) {
      const result = await researchCall(app, prefix + "/" + step, {});
      assert.equal(result.statusCode, 200, result.body);
    }
    const response = await researchCall(app, "/research/curate", {
      runIds: [run.id],
      maxMinutes: 30,
    });
    const value = KnowledgePackage.parse(response.json());
    assert.equal(value.quality, "qualified");
    const search = MemoryReport.parse(
      (
        await researchCall(app, "/research/memory/search", {
          query: "consensus",
        })
      ).json(),
    );
    assert.ok(search.privateCount > 0);
    assert.equal(search.publicCount, 0);
    assert.ok(
      search.entries.every(
        (e) => e.scope === "user:u" && e.status === "active",
      ),
    );
    assert.equal(
      MemoryReport.parse(
        (
          await researchCall(other, "/research/memory/search", {
            query: "consensus",
          })
        ).json(),
      ).entries.length,
      0,
    );
    assert.equal(
      PackageFreshness.parse(
        (await researchCall(app, prefix + "/freshness", {})).json(),
      ).status,
      "current",
    );
    const next = RankingResult.parse(
      (
        await researchCall(app, "/research/rank", {
          mode: "revision",
          maxRuns: 1,
          budget,
        })
      ).json(),
    ).runs[0];
    assert.ok(next);
    assert.notEqual(next.id, run.id);
    const reused = Investigation.parse(
      (
        await researchCall(
          app,
          "/research/runs/" + next.id + "/investigate",
          {},
        )
      ).json(),
    );
    assert.ok(
      reused.results.some((result) =>
        result.documents.some((d) => d.reusedMemoryId),
      ),
      JSON.stringify({
        run: reused.run,
        brief: reused.brief,
        results: reused.results,
        search,
      }),
    );
    const passage = value.sequence[0]?.passages[0];
    assert.ok(passage);
    const sourceId = passage.sourceIds[0];
    assert.ok(sourceId);
    assert.equal(
      (
        await researchCall(app, "/knowledge/imports", {
          sourceId,
          document: {
            title: "Revised consensus analysis",
            canonicalUrl: passage.canonicalUrl,
            type: "research_paper",
            description: "Updated consensus source with a new version.",
          },
        })
      ).statusCode,
      201,
    );
    const freshness = PackageFreshness.parse(
      (await researchCall(app, prefix + "/freshness", {})).json(),
    );
    assert.equal(freshness.status, "needs_review");
    const updated = MemoryReport.parse(
      (
        await researchCall(app, "/research/memory/search", {
          query: "consensus",
        })
      ).json(),
    );
    assert.ok(
      updated.entries.some(
        (e) =>
          e.passage.documentId === passage.documentId &&
          e.status === "superseded",
      ),
    );
    assert.equal(
      (await researchCall(other, prefix + "/freshness", {})).statusCode,
      404,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});

test("public source memory is visible across learners without identifiers of the originating learner", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  const otherRuntime = createRuntime(url),
    other = createServer(otherRuntime, {
      userId: "other",
      userToken: researchToken,
    });
  try {
    const run = await prepareResearch(
      app,
      { maxDocuments: 6, maxIterations: 3, maxTokens: 0, maxCostMicros: 0 },
      "public",
    );
    const prefix = "/research/runs/" + run.id;
    for (const step of ["investigate", "evidence", "synthesis", "gaps"]) {
      const result = await researchCall(app, prefix + "/" + step, {});
      assert.equal(result.statusCode, 200, result.body);
    }
    const result = await researchCall(app, "/research/curate", {
      runIds: [run.id],
      maxMinutes: 30,
    });
    assert.equal(KnowledgePackage.parse(result.json()).quality, "qualified");
    const visible = MemoryReport.parse(
      (
        await researchCall(other, "/research/memory/search", {
          query: "consensus",
        })
      ).json(),
    );
    assert.ok(visible.publicCount > 0);
    assert.equal(visible.privateCount, 0);
    assert.ok(
      visible.entries.every(
        (entry) =>
          entry.scope === "public" &&
          !Object.hasOwn(entry, "userId") &&
          !Object.hasOwn(entry.passage, "sourceIds"),
      ),
    );
    assert.equal(
      (await researchCall(other, prefix + "/package")).statusCode,
      404,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});
