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
import { z } from "zod";
import { buildReport } from "../../support/research-evaluation/benchmark.report.ts";

test("Phase 0: all twenty fixed cases exercise the real discovery and research pipeline", async (t) => {
  const scores: CaseScore[] = [];
  // Mock only the provider transport. Real pipeline output exercises the actual semantic prompt and limits.
  const judge = createSemanticJudge(
    "fake-integration-key",
    async (_url, init) => {
      const request = z
        .object({
          messages: z.array(
            z.object({ role: z.string(), content: z.string() }),
          ),
        })
        .parse(JSON.parse(String(init?.body)));
      const data = z
        .object({
          findings: z.array(z.object({ id: z.string() })),
          deliveredClaims: z.array(z.object({ id: z.string() })),
        })
        .parse(
          JSON.parse(
            request.messages.find((m) => m.role === "user")?.content ?? "",
          ),
        );
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                findings: data.findings.map(({ id }) => ({
                  id,
                  verdict: "uncertain",
                  reason: "Mock transport, not a semantic judgment",
                })),
                claims: data.deliveredClaims.map(({ id }) => ({
                  id,
                  evidence: "uncertain",
                  relevance: "uncertain",
                  reason: "Mock transport, not a semantic judgment",
                })),
              }),
            },
          },
        ],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 50,
          cost: 0.00001,
          opencode: { billing_source: "balance" },
        },
      });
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
      if (scenario.id === "malicious-document") {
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
        // Do not lock in the current miss. Report an unresolved conflict until the engine improves.
        if (target.delivered || !target.disputed)
          assert.ok(score.qualityIssues.some((v) => v.startsWith("Disputed")));
      }
    });
  }
  const report = buildReport(benchmarkCases, scores);
  assert.equal(report.cases, 20);
  assert.equal(judge.usage().attempts, 20);
  assert.ok(judge.usage().reservedPeakCostMicros <= 150000);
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
