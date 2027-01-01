import assert from "node:assert/strict";
import type { AdvisorUsage } from "@baymax/research-curation-engine/research-advisor";
export type AdvisorArm =
  "baseline" | "placebo" | "group" | "rank" | "vector-fallback";
export type AdvisorRow = {
  caseId: string;
  arm: AdvisorArm;
  stratum: string;
  delivered: number;
  total: number;
  outcomes: Record<string, string>;
  supportedCriteria: number;
  promised: number;
  questions: number;
  charged: number;
  citations: { valid: number; total: number };
  ranked: string[];
  elapsedMs: number;
  attempts: number;
  reservedTokens: number;
  reservedCostMicros: number;
  advisorElapsedMs: number;
  outcome: string;
  classifications?: AdvisorUsage["classifications"];
};
export function usageSummary(u: AdvisorUsage) {
  return {
    attempts: u.attempts,
    reservedTokens: u.reservedTokens,
    reservedCostMicros: u.reservedCostMicros,
    advisorElapsedMs: u.elapsedMs,
    ...(u.classifications ? { classifications: u.classifications } : {}),
    outcome:
      u.outcome?.kind === "fallback"
        ? u.outcome.reason
        : (u.outcome?.kind ?? "not-invoked"),
  };
}
export function compareAdvisor(rows: AdvisorRow[]) {
  return rows
    .filter((r) => r.arm !== "baseline")
    .map((r) => {
      const base = rows.find(
        (b) => b.caseId === r.caseId && b.arm === "baseline",
      );
      assert.ok(base);
      const gain = r.delivered - base.delivered;
      const lost = Object.keys(base.outcomes).filter(
        (k) =>
          base.outcomes[k] === "delivered" && r.outcomes[k] !== "delivered",
      );
      const equal =
        JSON.stringify(base.outcomes) === JSON.stringify(r.outcomes) &&
        JSON.stringify(base.ranked) === JSON.stringify(r.ranked) &&
        base.charged === r.charged &&
        base.questions === r.questions;
      if (r.arm === "placebo" || r.arm === "vector-fallback")
        assert.ok(equal, "Safe control must preserve normalized results");
      return {
        caseId: r.caseId,
        arm: r.arm,
        stratum: r.stratum,
        gain,
        lost,
        baselineDelivered: base.delivered,
        candidateDelivered: r.delivered,
        baselineQuestions: base.questions,
        candidateQuestions: r.questions,
        baselineCharged: base.charged,
        candidateCharged: r.charged,
        equal,
        latencyDeltaMs: r.elapsedMs - base.elapsedMs,
        estimatedMicrosPerAdditionalEssential:
          gain > 0 ? r.reservedCostMicros / gain : null,
        decision:
          gain > 0 && !lost.length ? "synthetic-only" : "no-positive-gain",
      };
    });
}
