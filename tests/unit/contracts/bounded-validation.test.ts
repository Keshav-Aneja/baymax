import test from "node:test";
import assert from "node:assert/strict";
import {
  GatewaySearchInput,
  RoutingPlanInput,
} from "@baymax/contracts/knowledge-opportunities";
import { SemanticDecisions } from "@baymax/contracts/research-curation";
test("oversized invalid provider and semantic collections are rejected without per-element error amplification", () => {
  const oversized = Array.from({ length: 2000 }, () => null);
  for (const result of [
    GatewaySearchInput.safeParse({
      query: "inference",
      providers: oversized,
      consent: true,
    }),
    RoutingPlanInput.safeParse({
      objective: "inference engineering",
      publicQuery: "inference",
      permittedProviders: oversized,
    }),
    SemanticDecisions.safeParse({ decisions: oversized }),
  ]) {
    assert.equal(result.success, false);
    if (!result.success)
      assert.ok(result.error.issues.length < 50, "Issue count must be bounded");
  }
});
