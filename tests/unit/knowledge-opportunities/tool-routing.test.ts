import test from "node:test";
import assert from "node:assert/strict";
import {
  RoutingPlan,
  RoutingPlanInput,
  type CapabilityDescriptor,
  type RoutingStepResult,
} from "@baymax/contracts/knowledge-opportunities";
import { buildStrategy } from "@baymax/knowledge-opportunity-engine/policies/tool-routing";
import {
  initialRun,
  reserveBatch,
  settleStep,
  telemetry,
} from "@baymax/knowledge-opportunity-engine/policies/routing-run";

const at = "2027-01-02T00:00:00Z";
const cap = (
  provider: CapabilityDescriptor["provider"],
  capabilities: CapabilityDescriptor["capabilities"],
  enabled = true,
): CapabilityDescriptor => ({
  provider,
  capabilities,
  enabled,
  dailyLimit: 10,
  monthlyLimit: 100,
  minimumIntervalMs: 1000,
  evidence: "discovery-only",
  executionMode: "http",
});
const caps = [
  cap("github", ["engineering.repository", "engineering.release"]),
  cap("context7", ["engineering.documentation"]),
  cap("openalex", ["academic.search"]),
  cap("arxiv", ["academic.search"]),
  cap("brave", ["web.search"]),
  cap("bluesky", ["social.discussion"]),
  cap("crossref", ["academic.status"], false),
  cap("document-http", ["document.extract"]),
];
function plan(objective: string, extra: Partial<RoutingPlanInput> = {}) {
  const input = RoutingPlanInput.parse({
    objective,
    publicQuery: "explicit public topic",
    permittedProviders: caps.map((c) => c.provider),
    maxCalls: 6,
    ...extra,
  });
  return RoutingPlan.parse({
    id: "plan-1",
    userId: "owner",
    version: 1,
    createdAt: at,
    input,
    ...buildStrategy(input, caps),
  });
}
const done = (
  status: RoutingStepResult["status"],
  docs: string[] = [],
): RoutingStepResult => ({
  status,
  executionIds: ["execution-1"],
  documentIds: docs,
  calls: 1,
  newVersions: docs.length,
  eligibleEvidenceIds: [],
});
test("objective-specific strategies use only approved query and enabled capabilities", () => {
  const cases = [
    ["inference engineering", "engineering", "github"],
    ["understand quarks", "academic", "openalex"],
    ["closing the AI verification loop", "verification", "openalex"],
    ["latest releases", "emerging", "bluesky"],
    ["learn basics", "foundational", "openalex"],
  ] as const;
  for (const [objective, kind, provider] of cases) {
    const p = plan(objective + " PRIVATE-USER-DETAIL");
    assert.equal(p.class, kind);
    assert.equal(p.steps[0]?.provider, provider);
    assert.ok(p.plannedCalls <= p.input.maxCalls);
    assert.ok(!JSON.stringify(p.steps).includes("PRIVATE-USER-DETAIL"));
  }
  const verification = plan("verify claim", {
    counterQuery: "public counterexample",
  });
  assert.ok(
    verification.steps.some(
      (s) =>
        s.branch === "counterevidence" &&
        JSON.stringify(s.operation).includes("public counterexample"),
    ),
  );
  const restricted = plan("inference engineering", {
    permittedProviders: ["github"],
    maxCalls: 6,
  });
  assert.ok(restricted.steps.every((s) => s.provider === "github"));
  assert.equal(
    plan("understand quarks", { permittedProviders: ["crossref"] }).steps
      .length,
    0,
  );
  const quick = plan("inference engineering", { maxCalls: 1 });
  assert.equal(quick.steps.length, 1);
  assert.equal(quick.depth, "quick");
});
test("durable claims limit concurrency, never reissue ambiguous reservations, and suppress redundant fallbacks", () => {
  const p = plan("inference engineering");
  let batch = reserveBatch(initialRun(p, "run-1", at), p, at);
  assert.equal(batch.claimed.length, 2);
  assert.equal(reserveBatch(batch.run, p, at).claimed.length, 0);
  const primary = batch.claimed[0]!,
    secondary = batch.claimed[1]!;
  const settled = settleStep(
    batch.run,
    primary,
    done("succeeded", ["doc-1"]),
    at,
  );
  const final = reserveBatch(
    settleStep(settled, secondary, done("succeeded", ["doc-2"]), at),
    p,
    at,
  );
  assert.equal(
    final.run.steps.find(
      (s) => p.steps.find((x) => x.id === s.stepId)?.fallbackOf === primary.id,
    )?.status,
    "skipped",
  );
  assert.equal(final.run.actualCalls, 2);
  assert.equal(final.run.sufficiency, "metadata-only");
  assert.equal(final.run.status, "completed");
  batch = reserveBatch(batch.run, p, "2027-01-02T00:06:00Z");
  assert.equal(batch.run.uncertainCalls, 2);
  assert.ok(
    !batch.claimed.some((s) => s.id === primary.id || s.id === secondary.id),
  );
  assert.ok(batch.run.reservedCalls <= p.input.maxCalls);
  assert.equal(
    telemetry([{ plan: p, run: batch.run }]).reduce(
      (n, row) => n + row.uncertain,
      0,
    ),
    2,
  );
});
test("explicit source rights reserved independently and time limit stops new work", () => {
  const p = plan("inference engineering", {
    maxCalls: 2,
    maxMinutes: 1,
    authorizedDocuments: [
      {
        documentId: "doc-1",
        documentVersion: 1,
        url: "https://example.org/article",
        format: "html",
        permission: { basis: "owner-authorized-private-use", attested: true },
        consent: true,
      },
    ],
  });
  assert.equal(p.steps.at(-1)?.branch, "acquisition");
  const first = reserveBatch(initialRun(p, "run-2", at), p, at);
  assert.equal(first.claimed.length, 1);
  const after = settleStep(first.run, first.claimed[0]!, done("succeeded"), at);
  const expired = reserveBatch(after, p, "2027-01-02T00:01:01Z");
  assert.equal(expired.claimed.length, 0);
  assert.equal(expired.run.steps.at(-1)?.status, "skipped");
});
