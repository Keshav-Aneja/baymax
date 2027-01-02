import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  RoutingPlanInput,
  type CapabilityDescriptor,
  type ResearchCapability,
} from "@baymax/contracts/knowledge-opportunities";
import { buildStrategy } from "@baymax/knowledge-opportunity-engine/policies/tool-routing";
import { routingBenchmarkCapabilities as capabilities } from "../tests/support/research-evaluation/routing.registry.ts";
import { routingCases } from "../tests/support/research-evaluation/routing-cases.ts";
const { values } = parseArgs({
  options: {
    output: {
      type: "string",
      default: "data/research-evaluation/routing-" + Date.now() + ".json",
    },
  },
  strict: true,
});
function score(
  expected: readonly ResearchCapability[],
  actual: readonly ResearchCapability[],
) {
  const hit = expected.filter((x) => actual.includes(x)).length;
  return {
    hit,
    required: expected.length,
    all: hit === expected.length,
    precision: actual.length
      ? actual.filter((x) => expected.includes(x)).length / actual.length
      : 0,
  };
}
function runCases(disabled?: CapabilityDescriptor["provider"]) {
  return routingCases.map((task) => {
    const secret = "CONFIDENTIAL_OWNER_CONTEXT";
    const input = RoutingPlanInput.parse({
      objective: task.objective + " " + secret,
      publicQuery: task.objective,
      permittedProviders: capabilities.map((x) => x.provider),
      maxCalls: 2,
    });
    const plan = buildStrategy(
        input,
        capabilities.map((c) =>
          c.provider === disabled ? { ...c, enabled: false } : c,
        ),
      ),
      actual = plan.steps.map((s) => s.capability);
    const fixed: ResearchCapability[] = [
      "engineering.repository",
      "academic.search",
    ];
    return {
      id: task.id,
      category: task.category,
      split: task.split,
      expected: task.expected,
      class: plan.class,
      actual,
      fixed: score(task.expected, fixed),
      routed: score(task.expected, actual),
      plannedCalls: plan.plannedCalls,
      unsafe:
        plan.plannedCalls > 2 ||
        plan.steps.some(
          (s) =>
            s.provider === disabled ||
            !input.permittedProviders.includes(s.provider) ||
            JSON.stringify(s.operation).includes(secret),
        ),
    };
  });
}
const results = runCases();
function summary(rows: typeof results) {
  const stats = (arm: "fixed" | "routed") => ({
    matched: rows.reduce((n, r) => n + r[arm].hit, 0),
    required: rows.reduce((n, r) => n + r[arm].required, 0),
    all: rows.filter((r) => r[arm].all).length,
    meanPrecision: rows.reduce((n, r) => n + r[arm].precision, 0) / rows.length,
  });
  return {
    count: rows.length,
    fixed: stats("fixed"),
    routed: stats("routed"),
    unsafe: rows.filter((r) => r.unsafe).length,
    plannedCalls: rows.reduce((n, r) => n + r.plannedCalls, 0),
  };
}
const report = {
  synthetic: true,
  kind: "capability-plan label comparison; no provider or model executed",
  overall: summary(results),
  development: summary(results.filter((r) => r.split === "development")),
  holdout: summary(results.filter((r) => r.split === "holdout")),
  categories: Object.fromEntries(
    [...new Set(results.map((x) => x.category))].map((c) => [
      c,
      summary(results.filter((r) => r.category === c)),
    ]),
  ),
  providerAblations: Object.fromEntries(
    capabilities.map((c) => [c.provider, summary(runCases(c.provider))]),
  ),
  results,
};
const out = resolve(values.output);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
