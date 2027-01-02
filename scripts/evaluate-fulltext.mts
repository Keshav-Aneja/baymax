import { parseArgs } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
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
      default: "data/research-evaluation/fulltext-" + Date.now() + ".json",
    },
  },
  strict: true,
});
if (!process.env.BAYMAX_TEST_DATABASE_URL)
  throw Error("Disposable PostgreSQL required");
const judge = values.semantic
  ? createSemanticJudge(process.env.BAYMAX_MODEL_KEY ?? "")
  : undefined;
const results = [];
for (const [index, scenario] of fulltextCases.entries()) {
  const rows = await runFullTextComparison(scenario);
  let semantic;
  if (judge) {
    const input = fulltextJudgeInput(scenario, rows, index % 2 === 1);
    const result = await judge.judgeDecision(input);
    semantic = {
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
    };
  }
  const metrics = rows.map(({ claims, ...row }) => ({
    ...row,
    deliveredClaims: claims.length,
  }));
  results.push({ caseId: scenario.id, metrics, semantic });
  console.log(scenario.id, JSON.stringify({ metrics, semantic }));
}
const path = resolve(values.output);
await mkdir(dirname(path), { recursive: true });
await writeFile(
  path,
  JSON.stringify(
    {
      synthetic: true,
      semantic: values.semantic,
      results,
      usage: judge?.usage(),
    },
    null,
    2,
  ) + "\n",
  { flag: "wx" },
);
