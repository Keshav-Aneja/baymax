import { Effect } from "effect";
import type { AdvisorInput } from "@baymax/contracts/research-curation";
import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { AdvisorService } from "@baymax/research-curation-engine/research-advisor";
import { coherentGrouping } from "@baymax/research-curation-engine/policies/advice";
import { rebuildSearchGroups } from "@baymax/knowledge-opportunity-engine/policies/query-plan";
import { projectedCriterion } from "./research-advisor.mappers.ts";
export function adviseGroups(
  advisor: AdvisorService,
  plan: ObjectivePlan,
  context: LearnerContext,
  baseline: SearchGroup[],
  current: Effect.Effect<boolean>,
) {
  return Effect.gen(function* () {
    if (advisor.mode !== "group" || baseline.length < 2) return baseline;
    const ids = [...new Set(baseline.flatMap((g) => g.criterionIds))];
    const existing = plan.facets
      .flatMap((f) => f.criteria)
      .filter((c) => ids.includes(c.id));
    if (existing.length !== ids.length || existing.length > 32) return baseline;
    const mapping = new Map(existing.map((c, i) => ["c" + (i + 1), c.id]));
    const input: AdvisorInput = {
      kind: "group",
      criteria: existing.map((c, i) => projectedCriterion(c, "c" + (i + 1))),
      maxGroups: baseline.length,
    };
    if (!advisor.eligible(input)) return baseline;
    const result = yield* advisor.advise(
      input,
      current,
      JSON.stringify([plan.planVersion, baseline.map((g) => g.id)]),
    );
    if (result.kind !== "accepted" || result.advice.kind !== "group")
      return baseline;
    const partitions = result.advice.groups.map((g) =>
      g.criterionIds.flatMap((id) => mapping.get(id) ?? []),
    );
    if (!coherentGrouping(plan, baseline, partitions)) {
      yield* advisor.policyFallback("invalid");
      return baseline;
    }
    const rebuilt = rebuildSearchGroups(plan, context, baseline, partitions);
    if (!rebuilt) {
      yield* advisor.policyFallback("invalid");
      return baseline;
    }
    if (rebuilt.length >= baseline.length) {
      yield* advisor.policyFallback("no-improvement");
      return baseline;
    }
    return rebuilt;
  });
}
