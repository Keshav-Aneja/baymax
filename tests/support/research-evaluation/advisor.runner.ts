import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { Layer } from "effect";
import type { AdvisorInput } from "@baymax/contracts/research-curation";
import {
  noResearchAdvisor,
  type AdvisorUsage,
} from "@baymax/research-curation-engine/research-advisor";
import { reciprocalRankFusion } from "@baymax/research-curation-engine/policies/advice";
import {
  offlineResearchAdvisorLayer,
  type OfflineAdvisorConfig,
} from "../../../apps/backend/src/modules/research-curation/adapters/research-advisor.service.ts";
import { runLearningCase } from "./learning.runner.ts";
import { scoreLearning } from "./learning.scoring.ts";
import {
  advisorCases,
  approvedForCase,
  type AdvisorCase,
} from "./advisor-cases.ts";
import {
  deterministicReply,
  fakeAdvisorClient,
  type Reply,
} from "./advisor.fake.ts";
import {
  compareAdvisor,
  usageSummary,
  type AdvisorArm,
  type AdvisorRow,
} from "./advisor.metrics.ts";
export const fakePricing = {
  inputMicrosPerMillion: 1000,
  outputMicrosPerMillion: 1000,
};
export const fakeBudget = {
  maxDocuments: 25,
  maxIterations: 8,
  maxTokens: 20000,
  maxCostMicros: 100,
};
export function advisorConfig(
  c: AdvisorCase,
  mode: OfflineAdvisorConfig["mode"],
): OfflineAdvisorConfig {
  return {
    mode,
    consent: true,
    rights: "synthetic-original-v1",
    experimentOnly: true,
    configuredCap: true,
    budget: fakeBudget,
    pricing: fakePricing,
    approved: (i) => approvedForCase(c, i),
  };
}
export async function runAdvisorArm(
  c: AdvisorCase,
  arm: AdvisorArm,
  reply: Reply = deterministicReply,
): Promise<AdvisorRow> {
  const requests: AdvisorInput[] = [],
    usage: AdvisorUsage = {
      attempts: 0,
      reservedTokens: 0,
      reservedCostMicros: 0,
      elapsedMs: 0,
    };
  let actual = usage;
  const enabled = arm === "group" || arm === "rank" || arm === "placebo";
  const layer = enabled
    ? offlineResearchAdvisorLayer(advisorConfig(c, arm)).pipe(
        Layer.provide(fakeAdvisorClient(reply, requests)),
      )
    : noResearchAdvisor;
  const start = performance.now();
  const obs = await runLearningCase(
    c.input,
    {
      arm: "seed",
      minutes: 60,
      reverse: false,
      intentOnly: true,
      requestKey: "advisor-cycle",
      treatment: "phase06-shadow",
    },
    true,
    undefined,
    {
      layer,
      observe: (u) => {
        actual = u;
      },
    },
  );
  const score = scoreLearning(c.input, c.rubric, obs);
  assert.equal(requests.length, actual.attempts);
  assert.ok(
    actual.attempts <= 1 &&
      actual.reservedTokens <= fakeBudget.maxTokens &&
      actual.reservedCostMicros <= fakeBudget.maxCostMicros,
  );
  assert.ok(requests.every((i) => approvedForCase(c, i)));
  // No authorized pre-existing matched vectors in these frozen corpus fixtures.
  // The vector fallback uses the exact deterministic original ranking.
  if (arm === "vector-fallback") {
    const lexical = score.retrieved.map((source) => ({
      key: source,
      version: 1,
    }));
    assert.deepEqual(
      reciprocalRankFusion(lexical, [], "unavailable", 0),
      lexical.map((x) => x.key),
    );
  }
  const criteria = obs.objectiveShadows.flatMap((s) =>
    s.verdict.research.facets.flatMap((f) => f.results),
  );
  return {
    caseId: c.input.id,
    arm,
    stratum: c.stratum,
    delivered: score.coverage.numerator,
    total: score.coverage.denominator,
    outcomes: Object.fromEntries(score.outcomes.map((o) => [o.id, o.stage])),
    supportedCriteria: criteria.filter((r) => r.result.state === "supported")
      .length,
    promised: obs.objectiveShadows.reduce(
      (n, s) => n + s.plan.sessionFacetIds.length,
      0,
    ),
    questions: score.questions.length,
    charged: score.durableInvestigatedVersions,
    citations: {
      valid: score.citations.numerator,
      total: score.citations.denominator,
    },
    ranked: score.questions.flatMap((q) => q.sources),
    elapsedMs: Math.round(performance.now() - start),
    ...usageSummary(actual),
  };
}
export async function runAdvisorExperiment(output: string) {
  const rows: AdvisorRow[] = [];
  for (const c of advisorCases)
    for (const arm of [
      "baseline",
      "placebo",
      "group",
      "rank",
      "vector-fallback",
    ] as const) {
      const row = await runAdvisorArm(c, arm);
      rows.push(row);
      console.log(
        c.input.id,
        arm,
        row.delivered + "/" + row.total,
        "attempts",
        row.attempts,
        row.outcome,
      );
    }
  const report = {
    version: "advisor-offline-v1",
    mode: "deterministic-fake-only",
    decision: "keep disabled; no live model or human/locked evidence",
    rows,
    paired: compareAdvisor(rows),
    limits: {
      attemptsPerRun: 1,
      syntheticTokenCap: fakeBudget.maxTokens,
      syntheticCostCapMicros: fakeBudget.maxCostMicros,
      providerActualCostMicros: 0,
    },
    limitations: [
      "Placebo goes through the validated adapter and keeps deterministic order.",
      "Grouping only merges coherent same-role same-subject same-conditions partitions with deterministic local query rebuilding.",
      "Ranking can blend only the first eight already eligible candidates, one selected group and one call; level classifications do not adjust ranking.",
      "Missing authorized vectors use exact lexical fallback; no embeddings generated. Synthetic RRF policy tested separately.",
      "Fake responses and synthetic price reservations are not live-model effectiveness or actual billing.",
    ],
  };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
  return report;
}
