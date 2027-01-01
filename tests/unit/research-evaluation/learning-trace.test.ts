import assert from "node:assert/strict";
import test from "node:test";
import type { DecisionBatch } from "@baymax/knowledge-opportunity-engine/decision-observer";
import {
  learningTrace,
  validateTrace,
} from "../../support/research-evaluation/learning.trace.ts";

const batch: DecisionBatch = {
  stage: "discovery-rank",
  limit: 1,
  entries: [
    {
      documentId: "opaque-1",
      version: 1,
      inputRank: 1,
      outputRank: 1,
      reason: "selected",
      discoveryOnly: false,
      hasDescription: true,
      score: 0.5,
    },
    {
      documentId: "opaque-2",
      version: 1,
      inputRank: 2,
      outputRank: null,
      reason: "rank-cutoff",
      discoveryOnly: true,
      hasDescription: false,
      score: 0.3,
    },
  ],
};
test("decision traces reject raw text, invalid ranks and hidden truncation", () => {
  assert.deepEqual(validateTrace([batch]), [batch]);
  assert.throws(() => validateTrace([{ ...batch, query: "private goal" }]));
  assert.throws(() =>
    validateTrace([
      {
        ...batch,
        entries: [...batch.entries, { ...batch.entries[0], outputRank: 2 }],
      },
    ]),
  );
  const trace = learningTrace();
  for (let i = 0; i < 257; i++) trace.observe(batch);
  assert.throws(() => trace.snapshot(), /capacity exceeded/);
  const independent = learningTrace();
  assert.deepEqual(independent.snapshot(), []);
});
