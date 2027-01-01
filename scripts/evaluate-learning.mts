import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { learningCases } from "../tests/support/research-evaluation/learning-cases.ts";
import { objectiveRubricVersion } from "../tests/support/research-evaluation/learning.objective-rubric.ts";
import { traceVersion } from "../tests/support/research-evaluation/learning.trace.ts";
import { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";
import { Arm } from "../tests/support/research-evaluation/learning.validators.ts";
import { runLearningCase } from "../tests/support/research-evaluation/learning.runner.ts";
import {
  scoreLearning,
  type LearningScore,
} from "../tests/support/research-evaluation/learning.scoring.ts";
import {
  compareLearning,
  dataset,
  digest,
  metrics,
  matchLearningBaseline,
  pairedLosses,
  summarize,
} from "../tests/support/research-evaluation/learning.report.ts";

const { values } = parseArgs({
  options: {
    experiment: { type: "string" },
    case: { type: "string", multiple: true },
    arm: { type: "string", multiple: true },
    minutes: { type: "string", multiple: true },
    "intent-only": { type: "boolean", default: false },
    reverse: { type: "boolean", default: false },
    "request-key": { type: "string", default: "learning-cycle" },
    treatment: { type: "string" },
    baseline: { type: "string" },
    output: { type: "string" },
  },
});
if (values.experiment !== undefined) {
  if (values.experiment !== "acquisition" && values.experiment !== "advisor")
    throw Error("Unknown offline experiment");
  if (
    values.case ||
    values.arm ||
    values.minutes ||
    values.baseline ||
    values.treatment ||
    values.reverse ||
    values["intent-only"] ||
    values["request-key"] !== "learning-cycle"
  )
    throw Error(
      "Offline experiment uses its predeclared matched design; no overridden arms",
    );
  if (!process.env.BAYMAX_TEST_DATABASE_URL)
    throw Error("Disposable PostgreSQL required");
  const output = resolve(
    values.output ??
      "data/research-evaluation/" +
        values.experiment +
        "-" +
        Date.now() +
        ".json",
  );
  if (existsSync(output)) throw Error("Output already exists");
  await mkdir(dirname(output), { recursive: true });
  if (values.experiment === "acquisition") {
    const { runAcquisitionExperiment } =
      await import("../tests/support/research-evaluation/acquisition.runner.ts");
    await runAcquisitionExperiment(output);
  } else {
    const { runAdvisorExperiment } =
      await import("../tests/support/research-evaluation/advisor.runner.ts");
    await runAdvisorExperiment(output);
  }
  process.exit(0);
}
const cases = learningCases.filter(
  (c) => !values.case || values.case.includes(c.input.id),
);
const arms = Arm.array()
  .min(1)
  .parse(values.arm ?? Arm.options);
const times = (values.minutes ?? ["60"]).map(Number);
if (
  !cases.length ||
  (values.case && cases.length !== values.case.length) ||
  new Set(arms).size !== arms.length ||
  new Set(times).size !== times.length ||
  times.some((t) => ![6, 15, 60].includes(t)) ||
  !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(values["request-key"])
)
  throw Error(
    "Unknown or duplicate case, arm, minute limit or invalid request key",
  );
if (!process.env.BAYMAX_TEST_DATABASE_URL)
  throw Error(
    "Set BAYMAX_TEST_DATABASE_URL for disposable PostgreSQL + pgvector",
  );
const output = resolve(
  values.output ?? "data/research-evaluation/learning-" + Date.now() + ".json",
);
if (existsSync(output)) throw Error("Output already exists: " + output);
const baseline: unknown = values.baseline
  ? JSON.parse(await readFile(values.baseline, "utf8"))
  : undefined;
const treatment = LearningTreatment.parse(values.treatment ?? "legacy");
const settings = {
  intentOnly: values["intent-only"],
  reverse: values.reverse,
  requestKey: values["request-key"],
  ...(treatment === "legacy" ? {} : { treatment }),
};
if (baseline !== undefined)
  matchLearningBaseline(
    baseline,
    cases.flatMap(({ input, rubric }) =>
      times.flatMap((minutes) =>
        arms.map((arm) => ({
          caseId: input.id,
          arm,
          minutes,
          ...settings,
          outcomes: rubric.outcomes,
        })),
      ),
    ),
  );
const rows: LearningScore[] = [];
for (const { input, rubric } of cases)
  for (const minutes of times)
    for (const arm of arms) {
      const observation = await runLearningCase(input, {
        arm,
        minutes,
        ...settings,
      });
      const row = scoreLearning(input, rubric, observation);
      rows.push(row);
      console.log(
        input.id,
        arm,
        minutes,
        row.disposition,
        row.coverage.numerator + "/" + row.coverage.denominator,
        "delivered",
        row.initialLeadSlots,
        "lead slots",
        row.initialRepeatSlots,
        "repeats",
      );
    }
const report = {
  dataset,
  metrics,
  digest,
  traceVersion,
  objectiveRubricVersion,
  treatment,
  baseRevision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  gitTree: execFileSync("git", ["rev-parse", "HEAD^{tree}"], {
    encoding: "utf8",
  }).trim(),
  workingTreeClean: !execFileSync("git", ["status", "--porcelain"], {
    encoding: "utf8",
  }).trim(),
  node: process.version,
  icu: process.versions.icu,
  clock: "system",
  mode: "synthetic-offline",
  summary: summarize(rows),
  pairedLosses: pairedLosses(rows),
  comparison:
    baseline === undefined ? undefined : compareLearning(baseline, rows),
  rows,
};
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
console.log(output);
if (rows.some((r) => r.disposition === "failed")) process.exitCode = 1;
