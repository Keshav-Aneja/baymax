import { parseArgs } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { routingCases } from "../tests/support/research-evaluation/routing-cases.ts";
import { routingJudgeInput } from "../tests/support/research-evaluation/routing.semantic.ts";
import {
  fulltextCases,
  runFullTextComparison,
} from "../tests/support/research-evaluation/fulltext.runner.ts";
import { fulltextJudgeInput } from "../tests/support/research-evaluation/fulltext.semantic.ts";
import { createSemanticJudge } from "../tests/support/research-evaluation/semantic.service.ts";
const { values } = parseArgs({
  options: {
    semantic: { type: "boolean", default: false },
    output: {
      type: "string",
      default: "data/research-evaluation/toolkit-judge-" + Date.now() + ".json",
    },
  },
  strict: true,
});
if (!values.semantic)
  throw Error(
    "Use --semantic only for explicitly authorized independent model evaluation",
  );
if (!process.env.BAYMAX_TEST_DATABASE_URL)
  throw Error("Disposable PostgreSQL required");
const judge = createSemanticJudge(process.env.BAYMAX_MODEL_KEY ?? "");
const holdout = routingCases.filter((c) => c.split === "holdout");
const routing = [];
for (let offset = 0; offset < holdout.length; offset += 3) {
  const input = routingJudgeInput(holdout.slice(offset, offset + 3), offset);
  const result = await judge.judgeDecision(input);
  for (const [index, mapping] of input.mapping.entries()) {
    const answer = result.answers["task-" + (index + 1)];
    if (!answer) throw Error("Missing holdout decision");
    const probability = answer.probabilities[answer.choice] ?? 0;
    const verdict =
      probability < 0.65
        ? "uncertain"
        : answer.choice === "A" || answer.choice === "B"
          ? mapping[answer.choice]
          : answer.choice;
    routing.push({
      caseId: mapping.id,
      verdict,
      probability,
      confidence: answer.confidence,
      model: result.model,
    });
  }
}
const modules = [];
for (const [index, scenario] of fulltextCases.entries()) {
  const rows = await runFullTextComparison(scenario);
  const input = fulltextJudgeInput(scenario, rows, index % 2 === 1);
  const result = await judge.judgeDecision(input);
  modules.push({
    caseId: scenario.id,
    model: result.model,
    arms: input.mapping.map(({ id, arm }) => ({
      arm,
      judgments: Object.fromEntries(
        Object.entries(result.answers)
          .filter(([key]) => key.startsWith(id + "-"))
          .map(([key, answer]) => [
            key.slice(id.length + 1),
            {
              verdict:
                (answer.probabilities[answer.choice] ?? 0) >= 0.65
                  ? answer.choice
                  : "uncertain",
              confidence: answer.confidence,
              probability: answer.probabilities[answer.choice],
            },
          ]),
      ),
    })),
  });
}
const output = resolve(values.output);
await mkdir(dirname(output), { recursive: true });
await writeFile(
  output,
  JSON.stringify(
    {
      synthetic: true,
      semantic: true,
      routing,
      modules,
      usage: judge.usage(),
      limitations: [
        "Independent model judged synthetic route plans and three synthetic module comparisons, not live web acquisition or learner retention.",
      ],
    },
    null,
    2,
  ) + "\n",
  { flag: "wx" },
);
console.log(
  "Independent toolkit judge:",
  routing.length,
  "holdout plans;",
  modules.length,
  "module comparisons",
);
