import test from "node:test";
import assert from "node:assert/strict";
import { orderEquivalentProviders } from "@baymax/knowledge-opportunity-engine/policies/tool-memory";
import type { RoutingTelemetry } from "@baymax/contracts/knowledge-opportunities";
test("tool memory requires sufficient same-objective observations and never crosses capabilities", () => {
  const options = [
    { provider: "openalex", capability: "academic.search" },
    { provider: "arxiv", capability: "academic.search" },
    { provider: "github", capability: "engineering.repository" },
  ] as const;
  const low: RoutingTelemetry = {
    provider: "openalex",
    capability: "academic.search",
    class: "academic",
    attempts: 5,
    calls: 5,
    successful: 5,
    addedVersions: 1,
    eligibleEvidence: 0,
    uncertain: 0,
  };
  const high: RoutingTelemetry = {
    ...low,
    provider: "arxiv",
    addedVersions: 5,
    eligibleEvidence: 3,
  };
  assert.deepEqual(
    orderEquivalentProviders(options, "academic", [low, high]).map(
      (p) => p.provider,
    ),
    ["arxiv", "openalex", "github"],
  );
  assert.deepEqual(
    orderEquivalentProviders(options, "verification", [low, high]),
    options,
  );
  assert.deepEqual(
    orderEquivalentProviders(options, "academic", [low, { ...high, calls: 4 }]),
    options,
  );
  assert.deepEqual(
    orderEquivalentProviders(options, "academic", [
      low,
      { ...high, uncertain: 1 },
    ]),
    options,
  );
});
