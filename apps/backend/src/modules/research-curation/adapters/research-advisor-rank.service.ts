import { Effect } from "effect";
import type { AdvisorInput } from "@baymax/contracts/research-curation";
import type { RetrievedDocument } from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import type { GroupSearchContext } from "@baymax/research-curation-engine/retrieval";
import type { AdvisorService } from "@baymax/research-curation-engine/research-advisor";
import { advisorFit } from "@baymax/research-curation-engine/policies/advice";
import { rankForGroup } from "@baymax/knowledge-opportunity-engine/policies/answerability";
import { evidenceSegments } from "@baymax/contracts/knowledge-opportunities/evidence-text";
import { projectedCriterion } from "./research-advisor.mappers.ts";
type Ranked = ReturnType<typeof rankForGroup<RetrievedDocument>>;
export function adviseRanking(
  advisor: AdvisorService,
  context: LearnerContext,
  opportunity: KnowledgeOpportunity,
  groupContext: GroupSearchContext,
  baseline: Ranked,
  diverse: boolean,
  current: (docs: readonly RetrievedDocument[]) => Effect.Effect<boolean>,
) {
  return Effect.gen(function* () {
    if (!["rank", "placebo"].includes(advisor.mode) || baseline.length < 2)
      return baseline;
    const { group, plan } = groupContext;
    const facet = plan.facets.find((f) =>
      f.criteria.some((c) => group.criterionIds.includes(c.id)),
    );
    const criterion = facet?.criteria.find((c) =>
      group.criterionIds.includes(c.id),
    );
    if (!facet || !criterion) return baseline;
    const shortlist = baseline.slice(0, 8),
      items = shortlist.map((r) => r.item);
    const candidates = items.flatMap((item, i) => {
      const p = evidenceSegments(item.document.content.description ?? "")[0];
      return p ? [{ id: "p" + (i + 1), text: p.text }] : [];
    });
    // No missing entries or lead text can enter the request.
    if (candidates.length !== items.length) return baseline;
    const input: AdvisorInput = {
      kind: "rank",
      criterion: projectedCriterion(criterion, "c1"),
      role: facet.role,
      levelBand: "unknown",
      candidates,
    };
    if (!advisor.eligible(input)) return baseline;
    const response = yield* advisor.advise(
      input,
      current(items),
      JSON.stringify([
        plan.planVersion,
        group.id,
        items.map((i) => [i.document.id, i.document.version]),
      ]),
    );
    if (
      response.kind !== "accepted" ||
      response.advice.kind !== "rank" ||
      advisor.mode === "placebo"
    )
      return baseline;
    const byId = new Map(
      items.map((item, i) => [
        "p" + (i + 1),
        item.document.id + ":" + item.document.version,
      ]),
    );
    const fits = new Map(
      response.advice.items.flatMap((i) => {
        const mapped = byId.get(i.id);
        return mapped ? [[mapped, advisorFit[i.fit]] as const] : [];
      }),
    );
    if (fits.size !== items.length) {
      yield* advisor.policyFallback("invalid");
      return baseline;
    }
    const ranked = rankForGroup(
      items,
      group,
      plan,
      context,
      diverse,
      opportunity.topicIds,
      fits,
    );
    if (ranked.length !== items.length) {
      yield* advisor.policyFallback("invalid");
      return baseline;
    }
    if (
      ranked.every(
        (r, i) =>
          r.item.document.id === items[i]?.document.id &&
          r.item.document.version === items[i]?.document.version,
      )
    ) {
      yield* advisor.policyFallback("no-improvement");
      return baseline;
    }
    return [...ranked, ...baseline.slice(items.length)];
  });
}
