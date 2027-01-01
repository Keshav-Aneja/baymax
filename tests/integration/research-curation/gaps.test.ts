import test from "node:test";
import assert from "node:assert/strict";
import {
  GapReport,
  Investigation,
  ResearchRun,
  CanonicalSynthesis,
} from "@baymax/contracts/research-curation";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("adaptive research spends remaining quota on important unanswered questions, persists new evidence and stops", async (t) => {
  const url = await isolatedDatabase(t);
  let runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  const otherRuntime = createRuntime(url),
    other = createServer(otherRuntime, {
      userId: "other",
      userToken: researchToken,
    });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    const prefix = "/research/runs/" + run.id;
    const investigation = Investigation.parse(
      (await researchCall(app, prefix + "/investigate", {})).json(),
    );
    assert.ok(
      investigation.results.some(
        (item) => item.reason === "reserved-for-follow-up",
      ),
    );
    assert.ok(investigation.run.usage.maxIterations < run.budget.maxIterations);
    assert.equal(
      (await researchCall(app, prefix + "/evidence", {})).statusCode,
      200,
    );
    assert.ok(
      CanonicalSynthesis.parse(
        (await researchCall(app, prefix + "/synthesis", {})).json(),
      ).findings.length > 0,
    );
    const sourceId = run.opportunity.candidates[0]?.sourceIds[0];
    assert.ok(sourceId);
    assert.equal(
      (
        await researchCall(app, "/knowledge/imports", {
          sourceId,
          document: {
            title: "Consensus tradeoffs limitations new engineering analysis",
            canonicalUrl: "https://example.org/new-tradeoff",
            type: "research_paper",
            description:
              "Consensus uses coordination messages and introduces a latency trade-off.",
          },
        })
      ).statusCode,
      201,
    );
    const response = await researchCall(app, prefix + "/gaps", {
      maxFollowups: 3,
    });
    assert.equal(response.statusCode, 200, response.body);
    const report = GapReport.parse(response.json());
    const resolved = report.gaps.find((gap) => gap.status === "resolved");
    assert.ok(resolved, responses(report));
    assert.ok(resolved.followup?.atoms.length);
    assert.ok(
      resolved.followup?.passages.some(
        (p) => p.canonicalUrl === "https://example.org/new-tradeoff",
      ),
    );
    assert.ok(
      report.gaps.some(
        (gap) => gap.type === "applicability" && gap.status === "unresolvable",
      ),
    );
    const final = ResearchRun.array()
      .parse((await researchCall(app, "/research/runs")).json())
      .find((item) => item.id === run.id);
    assert.ok(final);
    assert.equal(final.status, "curating");
    assert.ok(
      final.usage.maxDocuments <= run.budget.maxDocuments &&
        final.usage.maxIterations <= run.budget.maxIterations,
    );
    assert.equal((await researchCall(other, prefix + "/gaps")).statusCode, 404);
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(url);
    app = createServer(runtime, { userId: "u", userToken: researchToken });
    assert.deepEqual(
      GapReport.parse(
        (await researchCall(app, prefix + "/gaps", { maxFollowups: 3 })).json(),
      ),
      report,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});
function responses(report: GapReport) {
  return JSON.stringify(
    report.gaps.map((gap) => [gap.question, gap.status, gap.resolution]),
  );
}

test("research with no remaining quota preserves unresolved gaps without new retrieval", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 1,
      maxIterations: 1,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    const prefix = "/research/runs/" + run.id;
    await researchCall(app, prefix + "/investigate", {});
    await researchCall(app, prefix + "/evidence", {});
    await researchCall(app, prefix + "/synthesis", {});
    const response = await researchCall(app, prefix + "/gaps", {});
    assert.equal(response.statusCode, 200, response.body);
    const report = GapReport.parse(response.json());
    assert.equal(report.stopReason, "research-budget-exhausted");
    assert.ok(report.gaps.some((gap) => gap.status === "deferred"));
    assert.ok(report.gaps.every((gap) => gap.followup === undefined));
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
