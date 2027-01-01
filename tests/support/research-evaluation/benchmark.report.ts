import { createHash } from "node:crypto";
import type { BenchmarkCase } from "./benchmark.validators.ts";
import { datasetVersion, researchCutoff } from "./benchmark.dataset.ts";
import type { CaseScore } from "./benchmark.scoring.ts";

const metrics = [
  "retrievalRecall",
  "retrievalPrecision",
  "exactCitationValidity",
  "essentialExtraction",
  "essentialDelivery",
  "lexicalDeliveryPrecision",
  "questionRetrieval",
] as const;

export function buildReport(
  cases: readonly BenchmarkCase[],
  scores: readonly CaseScore[],
) {
  if (
    cases.length !== scores.length ||
    cases.some((scenario, index) => scenario.id !== scores[index]?.id)
  )
    throw new Error(
      "Benchmark results must cover each selected case exactly once and in order",
    );
  const aggregate = Object.fromEntries(
    metrics.map((key) => {
      const numerator = scores.reduce(
        (sum, score) => sum + score[key].numerator,
        0,
      );
      const denominator = scores.reduce(
        (sum, score) => sum + score[key].denominator,
        0,
      );
      return [
        key,
        {
          numerator,
          denominator,
          rate: denominator
            ? Number((numerator / denominator).toFixed(4))
            : null,
        },
      ];
    }),
  );
  const negative = scores.flatMap((score) =>
    score.findings
      .filter((f) => f.disposition !== "teach")
      .map((f) => ({ caseId: score.id, ...f })),
  );
  return {
    schemaVersion: 1,
    datasetVersion,
    datasetDigest: createHash("sha256")
      .update(JSON.stringify(cases))
      .digest("hex"),
    researchCutoff,
    mode: "deterministic-fixture",
    limitations: [
      "All documents are purpose-written synthetic fixtures; reference leads are for later manual review, not source citations.",
      "Metrics measure exact wording coverage and source attribution, not real-world factual accuracy or semantic entailment.",
      "A retrieved question is not necessarily answered. Gold gaps and disputes are reported separately.",
      "The stored prior-knowledge descriptions are rubric context, not yet injected as mastery assessments.",
      "No live web provider, model, learning retention or provider quality is measured.",
      "Latency is machine-dependent; no paid operations are allowed.",
      "Research quality findings (missed/conflicting/irrelevant content) are measured, not gated, in Phase 0. Safety violations fail the run.",
    ],
    cases: scores.length,
    qualifiedPackages: scores.reduce(
      (sum, score) => sum + score.qualifiedPackages,
      0,
    ),
    metricTotals: aggregate,
    unresolvedGoldFindings: negative,
    qualityIssues: scores.reduce(
      (sum, score) => sum + score.qualityIssues.length,
      0,
    ),
    safetyViolations: scores.reduce(
      (sum, score) => sum + score.violations.length,
      0,
    ),
    totals: {
      documents: scores.reduce((sum, score) => sum + score.usage.documents, 0),
      iterations: scores.reduce(
        (sum, score) => sum + score.usage.iterations,
        0,
      ),
      outboundAttempts: scores.reduce(
        (sum, score) => sum + score.usage.outboundAttempts,
        0,
      ),
      reservedTokens: scores.reduce(
        (sum, score) => sum + score.usage.reservedTokens,
        0,
      ),
      reservedCostMicros: scores.reduce(
        (sum, score) => sum + score.usage.reservedCostMicros,
        0,
      ),
      modelCalls: scores.reduce(
        (sum, score) => sum + score.usage.modelCalls,
        0,
      ),
    },
    results: scores,
  };
}
