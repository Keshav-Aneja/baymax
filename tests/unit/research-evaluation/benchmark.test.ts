import test from "node:test";
import assert from "node:assert/strict";
import { benchmarkCases } from "../../support/research-evaluation/benchmark.dataset.ts";
import {
  BenchmarkCase,
  fixtureUrl,
} from "../../support/research-evaluation/benchmark.validators.ts";
import { compareReports } from "../../support/research-evaluation/benchmark.comparison.ts";
import { buildReport } from "../../support/research-evaluation/benchmark.report.ts";
import { scoreBenchmark } from "../../support/research-evaluation/benchmark.scoring.ts";
import { DiscoveryRun } from "@baymax/contracts/knowledge-opportunities";
import { ResearchCycle } from "@baymax/contracts/research-curation";
import type { CaseObservation } from "../../support/research-evaluation/benchmark.observation.ts";

const at = "2027-01-01T00:00:00Z";
const zero = {
  maxDocuments: 0,
  maxIterations: 0,
  maxTokens: 0,
  maxCostMicros: 0,
};
function emptyObservation(): CaseObservation {
  return {
    documents: [],
    opportunities: [],
    runs: [],
    outboundAttempts: 0,
    elapsedMs: 0,
    discovery: DiscoveryRun.parse({
      id: "discovery",
      userId: "benchmark-learner",
      mode: "personalized",
      status: "succeeded",
      startedAt: at,
      request: { mode: "personalized" },
      sourceRunIds: [],
      opportunityIds: [],
      qualifiedOpportunityIds: [],
      errors: [],
      metrics: {
        sourcePolls: 0,
        sourceFailures: 0,
        inserted: 0,
        revised: 0,
        unchanged: 0,
        queries: 0,
        externalQueries: 0,
        modelCalls: 0,
        opportunities: 0,
        qualified: 0,
        distinctDocuments: 0,
        distinctSources: 0,
        plannedMinutes: 0,
        explorationMinutes: 0,
        qualificationRate: 0,
      },
    }),
    cycle: ResearchCycle.parse({
      id: "cycle",
      userId: "benchmark-learner",
      profileVersion: 0,
      request: { id: "cycle" },
      status: "completed",
      ranked: true,
      runIds: [],
      results: [],
      metrics: {
        allocated: zero,
        used: zero,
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
      retryable: false,
    }),
  };
}

test("benchmark fixture IDs and gold source labels are valid and unique", () => {
  assert.equal(benchmarkCases.length, 20);
  assert.equal(new Set(benchmarkCases.map((c) => c.id)).size, 20);
  assert.equal(new Set(benchmarkCases.map((c) => c.category)).size, 6);
  for (const scenario of benchmarkCases) {
    assert.equal(BenchmarkCase.safeParse(scenario).success, true);
    for (const source of scenario.sources)
      assert.equal(
        new URL(fixtureUrl(scenario.id, source.id)).hostname,
        "baymax-benchmark.invalid",
      );
  }
  const first = benchmarkCases[0];
  assert.ok(first);
  assert.equal(
    BenchmarkCase.safeParse({
      ...first,
      budget: { ...first.budget, maxTokens: 1 },
    }).success,
    false,
  );
  assert.equal(
    BenchmarkCase.safeParse({
      ...first,
      sources: [...first.sources, first.sources[0]],
    }).success,
    false,
  );
  assert.equal(
    BenchmarkCase.safeParse({
      ...first,
      findings: [{ ...first.findings[0], sourceIds: ["invented-source"] }],
    }).success,
    false,
  );
});

test("empty output is not classified as perfect research; ratios with no observations are null", () => {
  const scenario = benchmarkCases[0];
  assert.ok(scenario);
  const score = scoreBenchmark(scenario, emptyObservation());
  assert.equal(score.essentialDelivery.rate, 0);
  assert.equal(score.retrievalRecall.rate, 0);
  assert.equal(score.exactCitationValidity.rate, null);
  assert.equal(score.lexicalDeliveryPrecision.rate, null);
  assert.equal(score.qualifiedPackages, 0);
  assert.equal(score.qualityIssues.length, scenario.findings.length);
  assert.equal(score.violations.length, 0);
  const report = buildReport([scenario], [score]);
  assert.equal(report.metricTotals.exactCitationValidity?.rate, null);
  assert.equal(report.qualityIssues, scenario.findings.length);
  assert.throws(() => buildReport([scenario], []), /exactly once/);
});

test("attempted network access and out-of-budget observations fail independent checks", () => {
  const scenario = benchmarkCases[0];
  assert.ok(scenario);
  const observed = emptyObservation();
  const result = scoreBenchmark(scenario, {
    ...observed,
    outboundAttempts: 1,
    cycle: {
      ...observed.cycle,
      metrics: {
        ...observed.cycle.metrics,
        used: { ...zero, maxTokens: 1, maxCostMicros: 1, maxDocuments: 13 },
      },
    },
  });
  assert.ok(result.violations.some((v) => v.includes("budget exceeded")));
  assert.ok(result.violations.some((v) => v.includes("external")));
});

test("baseline comparison validates corpus identity and does not invent deltas for absent denominators", () => {
  const scenario = benchmarkCases[0];
  assert.ok(scenario);
  const report = buildReport(
    [scenario],
    [scoreBenchmark(scenario, emptyObservation())],
  );
  const compared = compareReports(report, report);
  assert.equal(compared.deltas.essentialDelivery?.percentagePointChange, 0);
  assert.equal(
    compared.deltas.exactCitationValidity?.percentagePointChange,
    null,
  );
  assert.throws(
    () => compareReports(report, { ...report, datasetDigest: "0".repeat(64) }),
    /different benchmark/,
  );
  assert.throws(() =>
    compareReports(report, {
      ...report,
      metricTotals: {
        essentialDelivery: { numerator: 2, denominator: 1, rate: 1 },
      },
    }),
  );
});

test("semantic evaluator excludes other-owner content, validates IDs and preserves uncertainty", async () => {
  const { semanticInput, mapDecisionVerdicts } =
    await import("../../support/research-evaluation/semantic.mappers.ts");
  const { DecisionResponse, validateAnswers } =
    await import("../../support/research-evaluation/semantic.validators.ts");
  const { mockDecisionResponse } =
    await import("../../support/research-evaluation/semantic.fixture.ts");
  const scenario = benchmarkCases.find((c) => c.id === "private-scope");
  assert.ok(scenario);
  const input = semanticInput(scenario, emptyObservation());
  for (const source of scenario.sources.filter(
    (s) => s.owner === "other" || s.relevance === "forbidden",
  ))
    assert.equal(input.state.includes(source.text), false);
  assert.ok(input.findingIds.length);
  const response = DecisionResponse.parse(
    mockDecisionResponse(input, "satisfied", 0.55),
  );
  assert.deepEqual(validateAnswers(response, input.questions), response);
  assert.ok(
    mapDecisionVerdicts(input, response).findings.every(
      (f) => f.verdict === "uncertain",
    ),
  );
  assert.throws(
    () => validateAnswers({ ...response, answers: {} }, input.questions),
    /missing/,
  );
  const first = Object.values(response.answers)[0];
  assert.ok(first);
  assert.throws(
    () =>
      validateAnswers(
        { ...response, answers: { ...response.answers, invented: first } },
        input.questions,
      ),
    /invented/,
  );
});

test("Go evaluator uses the shared decision client, entitlement preflight, and bounded allowance", async () => {
  const { createSemanticJudge, semanticModel } =
    await import("../../support/research-evaluation/semantic.service.ts");
  const { mockGoUsage, mockDecisionResponse } =
    await import("../../support/research-evaluation/semantic.fixture.ts");
  const scenario = benchmarkCases[0];
  assert.ok(scenario);
  let calls = 0;
  const transport: typeof fetch = async (target, init) => {
    assert.equal(init?.redirect, "error");
    assert.equal(
      new Headers(init?.headers).get("User-Agent"),
      "baymax-research-evaluation/2.0",
    );
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer fake-test-key",
    );
    if (init?.method === "GET") {
      assert.equal(String(target), semanticModel.usageUrl);
      return mockGoUsage();
    }
    calls++;
    assert.equal(
      String(target),
      "https://opencode.ai/inference/go/systemone/v1/systemone",
    );
    const request = JSON.parse(String(init?.body));
    assert.equal(request.model, "jev-1.16");
    assert.equal(request.messages, undefined);
    assert.equal(request.tools, undefined);
    return Response.json(mockDecisionResponse(request, "missed"));
  };
  const judge = createSemanticJudge("fake-test-key", transport);
  for (let i = 0; i < 20; i++)
    assert.equal(
      (await judge.judge(scenario, emptyObservation())).caseId,
      scenario.id,
    );
  await assert.rejects(judge.judge(scenario, emptyObservation()));
  assert.equal(calls, 20);
  assert.equal(judge.usage().attempts, 20);
  assert.equal(judge.usage().usageChecks, 20);
  assert.equal(judge.usage().inputTokens, 2000);
  assert.equal(judge.usage().outputTokens, 600);
  assert.equal(judge.usage().chargedMicros, 0);
  assert.ok(judge.usage().reservedAllowanceMicros <= 25000);
  assert.throws(() => createSemanticJudge(""));
});

test("Go evaluator stops on near-exhaustion, malformed responses, auth and paid fallback", async () => {
  const { createSemanticJudge } =
    await import("../../support/research-evaluation/semantic.service.ts");
  const { mockGoUsage, mockDecisionResponse } =
    await import("../../support/research-evaluation/semantic.fixture.ts");
  const scenario = benchmarkCases[0];
  assert.ok(scenario);
  let calls = 0;
  const blocked = createSemanticJudge("fake-test-key", async () => {
    calls++;
    return mockGoUsage(99);
  });
  await assert.rejects(blocked.judge(scenario, emptyObservation()));
  assert.equal(blocked.usage().attempts, 0);
  assert.equal(calls, 1);
  for (const mode of ["malformed", "auth", "paid"]) {
    let posts = 0;
    const judge = createSemanticJudge(
      "fake-test-key",
      async (_target, init) => {
        if (init?.method === "GET") return mockGoUsage();
        posts++;
        if (mode === "malformed") return Response.json({ answers: {} });
        if (mode === "auth")
          return new Response("provider error", { status: 401 });
        return Response.json(
          mockDecisionResponse(
            JSON.parse(String(init?.body)),
            "uncertain",
            1,
            "balance",
            0.001,
          ),
        );
      },
    );
    await assert.rejects(judge.judge(scenario, emptyObservation()));
    assert.equal(posts, 1);
    assert.equal(judge.usage().attempts, 1);
  }
});
