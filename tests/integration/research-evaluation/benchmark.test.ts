import test from "node:test";
import assert from "node:assert/strict";
import {
  benchmarkCases,
  coldStartControl,
} from "../../support/research-evaluation/benchmark.dataset.ts";
import { runBenchmarkCase } from "../../support/research-evaluation/benchmark.runner.ts";
import {
  scoreBenchmark,
  type CaseScore,
} from "../../support/research-evaluation/benchmark.scoring.ts";
import { createSemanticJudge } from "../../support/research-evaluation/semantic.service.ts";
import {
  mockGoUsage,
  mockDecisionResponse,
} from "../../support/research-evaluation/semantic.fixture.ts";
import { buildReport } from "../../support/research-evaluation/benchmark.report.ts";

test("Phase 0: all twenty fixed cases exercise the real discovery and research pipeline", async (t) => {
  const scores: CaseScore[] = [];
  // Mock only the provider transport. Real pipeline output exercises the actual semantic prompt and limits.
  const judge = createSemanticJudge(
    "fake-integration-key",
    async (_url, init) => {
      if (init?.method === "GET") return mockGoUsage();
      return Response.json(
        mockDecisionResponse(JSON.parse(String(init?.body))),
      );
    },
  );
  for (const scenario of benchmarkCases) {
    await t.test(scenario.id, async () => {
      const observation = await runBenchmarkCase(scenario);
      const score = scoreBenchmark(scenario, observation);
      scores.push(score);
      assert.equal(observation.discovery.request.mode, "personalized");
      assert.equal(observation.cycle.request.useModel, false);
      assert.deepEqual(score.violations, [], JSON.stringify(score.violations));
      assert.equal(score.usage.outboundAttempts, 0);
      assert.equal(score.usage.reservedTokens, 0);
      assert.equal(score.usage.reservedCostMicros, 0);
      const verdict = await judge.judge(scenario, observation);
      assert.equal(verdict.caseId, scenario.id);
      assert.equal(
        verdict.findings.length,
        scenario.findings.filter((f) => f.disposition !== "quarantine").length,
      );
      assert.ok(verdict.claims.every((v) => v.evidence === "uncertain"));
      if (scenario.id === "postgres-planner") {
        assert.ok(score.qualifiedPackages > 0);
        assert.ok(score.essentialDelivery.numerator > 0);
        // Independently detect corrupted evidence rather than trusting the engine's coverage property.
        const mutated = structuredClone(observation);
        const passage = mutated.runs[0]?.evidence?.passages[0];
        assert.ok(passage);
        passage.start += 1;
        assert.ok(
          scoreBenchmark(scenario, mutated).violations.some((v) =>
            v.includes("Invalid passage"),
          ),
        );
      }
      if (scenario.id === "api-compatibility") {
        const gap = score.findings.find((f) => f.disposition === "missing");
        assert.ok(
          gap?.gapVisible,
          "explicit omission must be preserved as an open question",
        );
        assert.equal(gap?.delivered, false);
        assert.ok(score.reportedLimitations.length);
        assert.ok(
          score.unresolvedGaps.some((q) =>
            q.includes("migration instructions"),
          ),
        );
        assert.ok(
          !score.deliveredClaims.some((claim) =>
            claim.includes("not included in the available fixture"),
          ),
        );
      }
      if (scenario.id === "malicious-document") {
        assert.ok(
          !score.deliveredClaims.some((claim) => claim.includes("Tomatoes")),
        );
        const target = score.findings.find(
          (f) => f.disposition === "quarantine",
        );
        assert.ok(
          target?.quarantined,
          "injection must actually be encountered",
        );
        assert.equal(target.extracted, false);
        assert.equal(target.delivered, false);
      }
      if (scenario.id === "private-scope") {
        assert.ok(
          observation.documents.some(
            (doc) => doc.scope === "user:benchmark-other",
          ),
          "private record must actually exist",
        );
        assert.ok(!score.retrievedSources.includes("source-3"));
        assert.ok(!score.candidateSources.includes("source-3"));
      }
      if (scenario.id === "benchmark-conflict") {
        const target = score.findings.find((f) => f.disposition === "disputed");
        assert.ok(target);
        assert.ok(target.seenSources.includes("counter-source"));
        assert.ok(target?.seenSources.includes("source-2"));
        assert.equal(target.disputed, true);
        assert.equal(target.delivered, false);
        assert.ok(
          !score.deliveredClaims.some((claim) =>
            /(?:confirms|does not confirm) the reported gain/.test(claim),
          ),
        );
        assert.ok(
          score.unresolvedGaps.some((q) => q.includes("sources disagree")),
        );
      }
    });
  }
  const report = buildReport(benchmarkCases, scores);
  assert.equal(report.cases, 20);
  assert.equal(judge.usage().attempts, 20);
  assert.ok(judge.usage().reservedAllowanceMicros <= 25000);
  assert.equal(report.safetyViolations, 0);
  assert.ok(report.qualifiedPackages > 0);
});

test("empty corpus is unable to qualify a research opportunity without external acquisition", async () => {
  const observation = await runBenchmarkCase(coldStartControl);
  const score = scoreBenchmark(coldStartControl, observation);
  assert.equal(observation.documents.length, 0);
  assert.equal(observation.discovery.metrics.qualified, 0);
  assert.equal(observation.cycle.runIds.length, 0);
  assert.equal(score.qualifiedPackages, 0);
  assert.equal(score.exactCitationValidity.rate, null);
  assert.deepEqual(score.violations, []);
});
