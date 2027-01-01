import assert from "node:assert/strict";
import { z } from "zod";
import type {
  DecisionBatch,
  DecisionObserver,
} from "@baymax/knowledge-opportunity-engine/decision-observer";

export const traceVersion = "decision-observer-v1";
const maxBatches = 256;
const maxEntries = 20_000;
const rank = z.number().int().positive().nullable();
const probability = z.number().min(0).max(1);
const entry = z
  .object({
    documentId: z.string().min(1).max(120),
    version: z.number().int().positive(),
    inputRank: rank,
    outputRank: rank,
    reason: z.enum([
      "selected",
      "below-threshold",
      "rank-cutoff",
      "scope-excluded",
      "not-examined-capacity",
      "overlap",
      "missing-provenance",
      "topic-mismatch",
      "previously-retrieved",
      "already-present",
      "version-unavailable",
      "evidence-ineligible",
    ]),
    discoveryOnly: z.boolean().nullable(),
    hasDescription: z.boolean().nullable(),
    score: probability.optional(),
    lexical: z
      .object({
        fullText: z.boolean(),
        tokenCoverage: probability,
        titleSimilarity: probability,
        score: probability,
      })
      .strict()
      .optional(),
    vectorScore: probability.optional(),
    answerability: z
      .object({
        potential: probability,
        subject: probability,
        relation: probability,
        requestedRole: probability,
        levelFit: probability,
        sourceFit: probability,
        baseScore: probability,
      })
      .strict()
      .optional(),
    origin: z.enum(["search", "memory", "seed"]).optional(),
  })
  .strict();

const batch = z
  .object({
    stage: z.enum([
      "discovery-rank",
      "discovery-scope",
      "opportunity-qualification",
      "research-retrieval",
      "research-pool",
    ]),
    limit: z.number().int().nonnegative().max(500),
    entries: entry.array().max(maxEntries),
  })
  .strict();

export function validateTrace(raw: unknown) {
  const batches = batch.array().max(maxBatches).parse(raw);
  assert.ok(
    batches.reduce((sum, b) => sum + b.entries.length, 0) <= maxEntries,
  );
  for (const b of batches) {
    const selected = b.entries.filter((e) => e.reason === "selected");
    assert.ok(selected.length <= b.limit, "Selection exceeds trace cutoff");
    assert.deepEqual(
      selected.map((e) => e.outputRank).sort((a, b) => (a ?? 0) - (b ?? 0)),
      Array.from({ length: selected.length }, (_, i) => i + 1),
      "Invalid selected ranks",
    );
    assert.ok(
      b.entries.every((e) => e.reason === "selected" || e.outputRank === null),
    );
  }
  return batches;
}

/** Test-owned bounded buffer; never serializes or sends data during application execution. */
export function learningTrace() {
  const batches: DecisionBatch[] = [];
  let count = 0;
  let overflow = false;
  const observe: DecisionObserver = (value) => {
    if (
      batches.length >= maxBatches ||
      count + value.entries.length > maxEntries
    ) {
      overflow = true;
      return;
    }
    batches.push(value);
    count += value.entries.length;
  };
  return {
    observe,
    snapshot() {
      assert.ok(
        !overflow,
        "Decision trace capacity exceeded; observations are incomplete",
      );
      validateTrace(batches);
      return batches.slice();
    },
  };
}
