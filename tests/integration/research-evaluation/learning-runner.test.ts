import assert from "node:assert/strict";
import test from "node:test";
import { learningCases } from "../../support/research-evaluation/learning-cases.ts";
import { runLearningCase } from "../../support/research-evaluation/learning.runner.ts";
import { scoreLearning } from "../../support/research-evaluation/learning.scoring.ts";
import {
  compareLearning,
  dataset,
  digest,
  metrics,
  pairedLosses,
} from "../../support/research-evaluation/learning.report.ts";
import type { Arm } from "../../support/research-evaluation/learning.validators.ts";

const settings = {
  requestKey: "learning-cycle",
  minutes: 60,
  reverse: false,
  intentOnly: false,
};
async function evaluate(id: string, arm: Arm, reverse = false) {
  const scenario = learningCases.find((c) => c.input.id === id);
  assert.ok(scenario);
  const { input, rubric } = scenario;
  const obs = await runLearningCase(input, { ...settings, arm, reverse });
  return { obs, row: scoreLearning(input, rubric, obs), input, rubric };
}

test("learning trace localizes displacement and incomplete ready handoffs in independent schemas", async () => {
  const { row: seed, obs, input, rubric } = await evaluate("quarks", "seed");
  assert.equal(seed.replayRequests, 0);
  assert.equal(seed.disposition, "ready");
  assert.equal(seed.coverage.numerator, 4);
  assert.equal(seed.coverage.denominator, 5);
  assert.equal(seed.initialSlots, 12);
  assert.equal(seed.uniqueInitialText, 5);
  assert.equal(
    seed.outcomes.find((o) => o.id === "flavors")?.stage,
    "retrieval",
  );
  const { row: augmented } = await evaluate("quarks", "seed-plus-both");
  assert.equal(augmented.replayRequests, 2);
  assert.equal(augmented.disposition, "ready");
  assert.equal(augmented.incompleteReady, true);
  assert.equal(augmented.coverage.numerator, 0);
  assert.equal(augmented.questionGaps, 0);
  assert.ok(augmented.initialLeadSlots > 0);
  assert.ok(
    augmented.trace.every((d) => !d.lead || !d.deliveredOffsets.length),
  );
  assert.equal(pairedLosses([seed, augmented])[0]?.lost.length, 4);
  const control = { dataset, digest, metrics, rows: [seed] };
  assert.deepEqual(
    compareLearning(control, [seed]).map((d) => d.lost),
    [[]],
  );
  assert.throws(() => compareLearning({ ...control, digest: "wrong" }, [seed]));
  assert.throws(() => compareLearning(control, [augmented]));
  const passage = obs.runs[0]?.evidence?.passages[0];
  assert.ok(passage);
  passage.start++;
  assert.throws(() => scoreLearning(input, rubric, obs), /Invalid passage/);
});

test("no opportunity stays in the denominator, duplicate sources provide alternative support", async () => {
  const { row } = await evaluate("verification", "cold-gateway");
  assert.equal(row.disposition, "no-opportunity");
  assert.equal(row.coverage.rate, 0);
  assert.equal(row.answerableCoverage.rate, null);
  assert.equal(row.replayRequests, 2);
  assert.equal(row.handedOffAtoms, 0);
  const { row: queue } = await evaluate("queues", "seed");
  const { row: reversed } = await evaluate("queues", "seed", true);
  assert.equal(queue.coverage.rate, 1);
  assert.deepEqual(reversed.outcomes, queue.outcomes);
  assert.equal(queue.outcomes[0]?.paths.length, 2);
});

test("actual decision trace exposes capacity cutoffs without changing learning results", async () => {
  const scenario = learningCases.find((c) => c.input.id === "quarks");
  assert.ok(scenario);
  const { input, rubric } = scenario;
  const trial = { ...settings, arm: "seed-plus-both" as const };
  const observed = await runLearningCase(input, trial);
  const plain = await runLearningCase(input, trial, false);
  const traced = scoreLearning(input, rubric, observed);
  const untraced = scoreLearning(input, rubric, plain);
  assert.deepEqual(traced.outcomes, untraced.outcomes);
  assert.equal(traced.disposition, untraced.disposition);
  assert.deepEqual(traced.questions, untraced.questions);
  assert.deepEqual(traced.used, untraced.used);
  assert.deepEqual(plain.decisionTrace, []);
  assert.ok(
    traced.decisionTrace.some(
      (b) =>
        b.stage === "discovery-rank" &&
        b.entries.some((e) => e.lexical && e.inputRank !== null),
    ),
  );
  assert.ok(
    traced.decisionTrace.some(
      (b) =>
        b.stage === "opportunity-qualification" &&
        b.entries.some((e) => e.reason === "not-examined-capacity"),
    ),
  );
  const retrieval = traced.decisionTrace.filter(
    (b) => b.stage === "research-retrieval",
  );
  assert.ok(
    retrieval.some((b) =>
      b.entries.some(
        (e) =>
          e.reason === "not-examined-capacity" || e.reason === "rank-cutoff",
      ),
    ),
  );
  const selected = retrieval.map((b) =>
    b.entries
      .filter((e) => e.reason === "selected")
      .sort((a, b) => (a.outputRank ?? 0) - (b.outputRank ?? 0))
      .map((e) => e.source),
  );
  for (const q of traced.questions.filter((q) => q.sources.length)) {
    assert.ok(
      selected.some(
        (sources) => JSON.stringify(sources) === JSON.stringify(q.sources),
      ),
      "Actual retrieval trace must agree with persisted question result",
    );
  }
  assert.ok(
    traced.decisionTrace.every((b) =>
      b.entries.every(
        (e) => !("documentId" in e) && !("query" in e) && !("text" in e),
      ),
    ),
  );
});
