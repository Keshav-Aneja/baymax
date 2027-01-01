import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  Coverage,
  ShadowVerdict,
  type EvidenceBundle,
  type KnowledgePackage,
  type CriterionResult,
  type GapReason,
} from "@baymax/contracts/research-curation";
import { criterionSupport } from "../evidence/criterion-support.policy.ts";

export function gradeCoverage(
  plan: ObjectivePlan,
  bundles: readonly EvidenceBundle[],
  sequence: KnowledgePackage["sequence"] | undefined,
  reason?: GapReason,
) {
  return Coverage.parse({
    planVersion: plan.planVersion,
    stage: sequence === undefined ? "research" : "delivery",
    facets: plan.facets.map((f) => {
      const results = f.criteria.map((c) => {
        const result: CriterionResult = reason
          ? { state: "missing", reason }
          : criterionSupport(c, bundles, sequence);
        return { criterionId: c.id, result };
      });
      const states = results.map((r) => r.result.state);
      const state =
        states.includes("conflicted") ||
        results.some(
          (r) => r.result.state === "missing" && r.result.reason === "conflict",
        )
          ? "conflicted"
          : states.every((s) => s === "supported")
            ? "supported"
            : states.includes("supported")
              ? "partial"
              : states.includes("uncertain")
                ? "uncertain"
                : "missing";
      return { facetId: f.id, state, results };
    }),
  });
}
export function shadowVerdict(
  plan: ObjectivePlan,
  bundles: readonly EvidenceBundle[],
  sequence: KnowledgePackage["sequence"],
  runId?: string,
) {
  const reason = runId ? undefined : ("no-run" as const);
  const research = gradeCoverage(plan, bundles, undefined, reason);
  const delivery = gradeCoverage(plan, bundles, sequence, reason);
  const complete =
    plan.planningState === "assessable" &&
    plan.sessionFacetIds.length > 0 &&
    plan.sessionFacetIds.every(
      (id) =>
        delivery.facets.find((f) => f.facetId === id)?.state === "supported",
    );
  const status = complete
    ? "complete"
    : plan.sessionFacetIds.length
      ? "incomplete"
      : "unassessed";
  return ShadowVerdict.parse({
    planVersion: plan.planVersion,
    ...(runId ? { runId } : {}),
    research,
    delivery,
    status,
    reasons: [
      ...new Set<GapReason>([
        ...(reason ? [reason] : []),
        ...(plan.pendingClauseIds.length ? ["unparsed" as const] : []),
        ...(complete ? [] : ["inadequate-support" as const]),
      ]),
    ],
    pendingClauseIds: plan.pendingClauseIds,
  });
}
