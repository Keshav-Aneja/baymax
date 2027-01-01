import {
  SearchGroup,
  type ObjectiveFacet,
  type ObjectivePlan,
  type Criterion,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import { objectiveKey } from "../learning-planner/objective-identity.policy.ts";
import { normalizeSearch, relationTerms } from "./query-terms.policy.ts";

const purposeFor: Record<ObjectiveFacet["role"], SearchGroup["purpose"]> = {
  definition: "foundation",
  comparison: "mechanism",
  mechanism: "mechanism",
  example: "application",
  application: "application",
  evidence: "evidence",
  limitation: "limitation",
};
const subjectKey = (s: string) =>
  normalizeSearch(s).replace(/^(?:a|an|the) /, "");
/** Keep the subject, object and conditions intact. Drop optional cues first;
 * never truncate a meaningful phrase into a different query. */
function compact(criterion: Criterion, subject: string, cue: string) {
  const required = [subject, criterion.object, ...criterion.conditions]
    .filter(Boolean)
    .join(" ");
  if (required.length > 300) return undefined;
  const withCue = [subject, cue, criterion.object, ...criterion.conditions]
    .filter(Boolean)
    .join(" ");
  return withCue.length <= 300 ? withCue : required;
}
export function scopedAliases(context: LearnerContext, subject: string) {
  const matches = context.topics.filter((t) =>
    [t.label, ...t.aliases].some((a) => subjectKey(a) === subjectKey(subject)),
  );
  const match = matches.length === 1 ? matches[0] : undefined;
  return match && !blockedTopic(context, match.id)
    ? [...new Set([match.label, ...match.aliases])]
        .filter((a) => subjectKey(a) !== subjectKey(subject))
        .sort()
    : [];
}
/** The session promise is fixed. Provisional and time-deferred facets stay
 * open rather than consuming retrieval budget. No external query is emitted. */
export function planSearchGroups(
  plan: ObjectivePlan,
  context: LearnerContext,
  remaining = 8,
  openCriterionIds?: ReadonlySet<string>,
): SearchGroup[] {
  if (plan.profileVersion !== context.profile.version || remaining <= 0)
    return [];
  const groups = new Map<string, SearchGroup>();
  const alternatives = new Map<string, (string | undefined)[]>();
  // A clarification-needed plan may collect limited introductory discovery
  // hints for explicitly named provisional concepts, not promise a lesson.
  // An assessable parent's deferred facets never consume session retrieval.
  const provisional =
    plan.planningState === "needs-clarification"
      ? plan.facets
          .filter(
            (f) =>
              f.role === "definition" &&
              f.clauseIds.every((id) => plan.pendingClauseIds.includes(id)),
          )
          .sort(
            (a, b) =>
              (a.criteria[0]?.subject.length ?? 0) -
                (b.criteria[0]?.subject.length ?? 0) ||
              a.id.localeCompare(b.id),
          )
          .slice(0, Math.min(2, Math.floor(plan.minutes / 3)))
      : [];
  const facets = plan.sessionFacetIds.length
    ? plan.facets.filter((f) => plan.sessionFacetIds.includes(f.id))
    : provisional;
  for (const facet of facets) {
    if (
      [
        ...facet.confirmedPrerequisiteConceptIds,
        ...facet.targetConceptIds,
      ].some((id) => blockedTopic(context, id))
    )
      continue;
    for (const criterion of facet.criteria) {
      if (openCriterionIds && !openCriterionIds.has(criterion.id)) continue;
      if (provisional.includes(facet) && criterion.relation !== "defines")
        continue;
      const [main, alternative] = relationTerms[criterion.relation];
      const primary = compact(criterion, criterion.subject, main);
      if (!primary) continue;
      const key = normalizeSearch(primary);
      const existing = groups.get(key);
      if (existing) {
        if (!existing.facetIds.includes(facet.id))
          existing.facetIds.push(facet.id);
        if (!existing.criterionIds.includes(criterion.id))
          existing.criterionIds.push(criterion.id);
        continue;
      }
      if (groups.size >= Math.min(8, remaining)) continue;
      const aliases = scopedAliases(context, criterion.subject);
      const candidates = [
        ...aliases.map((a) => compact(criterion, a, main)),
        compact(criterion, criterion.subject, alternative),
      ];
      alternatives.set(key, candidates);
      groups.set(key, {
        id: objectiveKey("search-group", [plan.planVersion, key]),
        planVersion: plan.planVersion,
        facetIds: [facet.id],
        criterionIds: [criterion.id],
        purpose: purposeFor[facet.role],
        primary,
        dependsOn: [],
      });
    }
  }
  // All primaries take precedence over alternates. Do not lose a required
  // criterion merely because another group's optional alias was the same query.
  const queries = new Set(groups.keys());
  return [...groups.entries()].map(([key, group]) => {
    const alternate = alternatives
      .get(key)
      ?.find((a) => a && !queries.has(normalizeSearch(a)));
    if (alternate) queries.add(normalizeSearch(alternate));
    return SearchGroup.parse({ ...group, ...(alternate ? { alternate } : {}) });
  });
}

/** Rebuild a validated partition using only deterministic existing query phrases. */
export function rebuildSearchGroups(
  plan: ObjectivePlan,
  context: LearnerContext,
  baseline: readonly SearchGroup[],
  partition: readonly string[][],
): SearchGroup[] | undefined {
  const all = baseline.flatMap((g) => g.criterionIds);
  if (
    partition.flat().length !== new Set(all).size ||
    new Set(partition.flat()).size !== partition.flat().length ||
    !partition.flat().every((id) => all.includes(id)) ||
    partition.length > baseline.length
  )
    return undefined;
  const result: SearchGroup[] = [];
  for (const ids of partition) {
    const fresh = planSearchGroups(plan, context, 8, new Set(ids));
    if (
      !fresh.length ||
      new Set(fresh.flatMap((g) => g.criterionIds)).size !== ids.length ||
      fresh.some((g) => g.dependsOn.length)
    )
      return undefined;
    const first = fresh[0];
    if (!first || fresh.some((g) => g.purpose !== first.purpose))
      return undefined;
    const primary = [...new Set(fresh.map((g) => g.primary))].join(" ");
    if (primary.length > 300) return undefined;
    const alternate = fresh.every((g) => g.alternate)
      ? [...new Set(fresh.map((g) => g.alternate))].join(" ")
      : undefined;
    result.push(
      SearchGroup.parse({
        id: objectiveKey("search-group", [
          plan.planVersion,
          normalizeSearch(primary),
        ]),
        planVersion: plan.planVersion,
        facetIds: [...new Set(fresh.flatMap((g) => g.facetIds))],
        criterionIds: ids,
        purpose: first.purpose,
        primary,
        dependsOn: [],
        ...(alternate && alternate.length <= 300 && alternate !== primary
          ? { alternate }
          : {}),
      }),
    );
  }
  if (new Set(result.map((g) => g.id)).size !== result.length) return undefined;
  return result;
}
