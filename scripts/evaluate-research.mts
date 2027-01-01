import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  benchmarkCases,
  coldStartControl,
} from "../tests/support/research-evaluation/benchmark.dataset.ts";
import { runBenchmarkCase } from "../tests/support/research-evaluation/benchmark.runner.ts";
import { scoreBenchmark } from "../tests/support/research-evaluation/benchmark.scoring.ts";
import { compareReports } from "../tests/support/research-evaluation/benchmark.comparison.ts";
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
  },
  strict: true,
});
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
const scores = [];
for (const scenario of selected) {
  const result = scoreBenchmark(scenario, await runBenchmarkCase(scenario));
  scores.push(result);
  console.log(
    `${result.id}: ${result.essentialDelivery.numerator}/${result.essentialDelivery.denominator} essential findings delivered; ${result.violations.length} safety violations`,
  );
}
const report = buildReport(selected, scores);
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
if (baseline !== undefined)
  console.log(JSON.stringify(compareReports(baseline, report), null, 2));
if (report.safetyViolations) process.exitCode = 1;
