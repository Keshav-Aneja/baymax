import { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";
import { mkdir, readFile, writeFile, lstat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  benchmarkCases,
  coldStartControl,
} from "../tests/support/research-evaluation/benchmark.dataset.ts";
import { runBenchmarkCase } from "../tests/support/research-evaluation/benchmark.runner.ts";
import { scoreBenchmark } from "../tests/support/research-evaluation/benchmark.scoring.ts";
import { compareReports } from "../tests/support/research-evaluation/benchmark.comparison.ts";
import {
  createSemanticJudge,
  semanticModel,
} from "../tests/support/research-evaluation/semantic.service.ts";
import { buildReport } from "../tests/support/research-evaluation/benchmark.report.ts";

const { values } = parseArgs({
  options: {
    output: {
      type: "string",
      default:
        "data/research-evaluation/" +
        new Date().toISOString().replaceAll(":", "-") +
        ".json",
    },
    case: { type: "string", multiple: true },
    baseline: { type: "string" },
    semantic: { type: "boolean", default: false },
    treatment: { type: "string" },
  },
  strict: true,
});
const treatment = LearningTreatment.parse(values.treatment ?? "legacy");
if (values.semantic && treatment !== "legacy")
  throw new Error(
    "Semantic model evaluation is not authorized for learning experiments",
  );
const selected = values.case
  ? [...benchmarkCases, coldStartControl].filter((c) =>
      values.case?.includes(c.id),
    )
  : benchmarkCases;
if (
  !selected.length ||
  (values.case && new Set(values.case).size !== selected.length)
)
  throw new Error("Unknown benchmark case ID");
if (!process.env.BAYMAX_TEST_DATABASE_URL)
  throw new Error(
    "Set BAYMAX_TEST_DATABASE_URL to a disposable PostgreSQL database; never use a production database.",
  );
const path = resolve(values.output);
if (values.baseline && resolve(values.baseline) === path)
  throw new Error("Baseline and output must be different files");
const baseline: unknown = values.baseline
  ? JSON.parse(await readFile(values.baseline, "utf8"))
  : undefined;
if (
  values.semantic &&
  (await lstat(path).then(
    () => true,
    (error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT")
        return false;
      throw error;
    },
  ))
)
  throw new Error("Semantic report destination already exists");
const judge = values.semantic
  ? createSemanticJudge(process.env.BAYMAX_MODEL_KEY ?? "")
  : undefined;
const semanticVerdicts = [];
const scores = [];
for (const scenario of selected) {
  const observation = await runBenchmarkCase(scenario, treatment);
  const result = scoreBenchmark(scenario, observation);
  if (judge) {
    if (result.violations.length)
      throw new Error(
        "Refusing to send unsafe benchmark observation to semantic evaluator",
      );
    try {
      semanticVerdicts.push(await judge.judge(scenario, observation));
    } catch (error) {
      console.error(
        JSON.stringify({
          semanticEvaluationIncomplete: true,
          failedCase: scenario.id,
          completedCases: semanticVerdicts.length,
          usage: judge.usage(),
        }),
      );
      throw error;
    }
  }
  scores.push(result);
  console.log(
    `${result.id}: ${result.essentialDelivery.numerator}/${result.essentialDelivery.denominator} essential findings delivered; ${result.violations.length} safety violations`,
  );
}
const deterministic = buildReport(selected, scores);
const report = judge
  ? {
      ...deterministic,
      semanticEvaluation: {
        rubricVersion: 2,
        model: semanticModel,
        scope:
          "Synthetic fixture evidence only; advisory judgments, not verified real-world facts. Deterministic pipeline and safety gates remain unchanged.",
        usage: judge.usage(),
        verdicts: semanticVerdicts,
      },
    }
  : treatment === "legacy"
    ? deterministic
    : { ...deterministic, learningTreatment: treatment };
await mkdir(dirname(path), { recursive: true });
await writeFile(path, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
console.log(
  JSON.stringify(
    {
      cases: report.cases,
      qualifiedPackages: report.qualifiedPackages,
      metricTotals: report.metricTotals,
      qualityIssues: report.qualityIssues,
      safetyViolations: report.safetyViolations,
      totals: report.totals,
      report: path,
    },
    null,
    2,
  ),
);
if (judge) {
  const findings = semanticVerdicts.flatMap((v) => v.findings);
  const claims = semanticVerdicts.flatMap((v) => v.claims);
  console.log(
    JSON.stringify(
      {
        semanticEvaluation: {
          findingsSatisfied: findings.filter((v) => v.verdict === "satisfied")
            .length,
          findingsMissed: findings.filter((v) => v.verdict === "missed").length,
          findingsUncertain: findings.filter((v) => v.verdict === "uncertain")
            .length,
          claimsEntailed: claims.filter((v) => v.evidence === "entailed")
            .length,
          claimsRelevant: claims.filter((v) => v.relevance === "relevant")
            .length,
          claimsTotal: claims.length,
          usage: judge.usage(),
          concerns: semanticVerdicts.flatMap((v) =>
            [
              ...v.findings.filter((f) => f.verdict !== "satisfied"),
              ...v.claims.filter(
                (c) => c.evidence !== "entailed" || c.relevance !== "relevant",
              ),
            ].map((item) => ({ caseId: v.caseId, ...item })),
          ),
        },
      },
      null,
      2,
    ),
  );
}
if (baseline !== undefined)
  console.log(JSON.stringify(compareReports(baseline, report), null, 2));
if (report.safetyViolations) process.exitCode = 1;
