import assert from "node:assert/strict";
import test from "node:test";
import { gapPriority } from "@baymax/research-curation-engine/policies/gaps";

test("value of information favors important, high-gain, inexpensive gaps and handles zero cost safely", () => {
  assert.ok(gapPriority(0.9, 0.9, 1) > gapPriority(0.5, 0.3, 2));
  assert.ok(gapPriority(0.9, 0.8, 1) > gapPriority(0.9, 0.8, 3));
  assert.equal(gapPriority(0.9, 0.8, 0), 0);
  assert.equal(gapPriority(0, 0.8, 1), 0);
});
