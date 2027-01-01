import type { Criterion } from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { blockedTopic } from "./learning-graph.policy.ts";
import { normalizeObjective } from "./objective-identity.policy.ts";

const normalizeTerm = (text: string) =>
  normalizeObjective(text).replace(/^(?:a|an|the)\s+/, "");

/** Resolve only exact canonical names and aliases. Scope is the authenticated
 * learner registry; absence does not imply mastery, and ambiguity/exclusion
 * must not silently become a different concept. */
export function objectiveConcepts(
  context: LearnerContext,
  criteria: readonly Omit<Criterion, "id">[],
): { ids: string[]; unresolved: boolean } {
  const ids = new Set<string>();
  for (const term of criteria.flatMap((c) => [
    c.subject,
    ...(c.object ? [c.object] : []),
  ])) {
    const normalized = normalizeTerm(term);
    const candidates = context.topics.filter((topic) =>
      [topic.label, ...(topic.aliases ?? [])].some(
        (alias) => normalizeTerm(alias) === normalized,
      ),
    );
    if (
      candidates.length > 1 ||
      candidates.some((topic) => blockedTopic(context, topic.id))
    )
      return { ids: [], unresolved: true };
    const topic = candidates[0];
    if (topic?.kind === "concept") ids.add(topic.id);
  }
  return { ids: [...ids].sort(), unresolved: false };
}
