import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  ObjectivePlan,
  type ObjectiveFacet,
  type ObjectiveClause,
  type LearningIntent,
} from "@baymax/contracts/knowledge-opportunities";
import { blockedTopic } from "./learning-graph.policy.ts";
import {
  normalizeObjective,
  objectiveKey,
} from "./objective-identity.policy.ts";

import { objectiveClauses, parseFacet } from "./objective-clause.policy.ts";
import { facetMinutes } from "./objective-cost.policy.ts";
import { objectiveConcepts } from "./objective-concepts.policy.ts";

export function buildObjectivePlan(
  context: LearnerContext,
  intent: LearningIntent,
  openCausalScope = false,
): { intent: LearningIntent; plan: ObjectivePlan } {
  const policyVersion = openCausalScope
    ? "objective-plan-v3"
    : "objective-plan-v2";
  const topic =
    context.topics.find((t) => t.id === intent.topicIds[0])?.label ??
    intent.topicIds[0] ??
    "";
  const source: ObjectiveClause["source"] = intent.reason.includes("Explicit")
    ? "goal"
    : intent.reason.includes("prerequisite")
      ? "bridge"
      : intent.mode === "revision"
        ? "review"
        : intent.reason.includes("focus")
          ? "focus"
          : "interest";
  const parsed = objectiveClauses(intent.objective);
  const bounded =
    parsed.length > 16 || !parsed.length
      ? [{ text: intent.objective, command: "" }]
      : parsed;
  const clauses = new Map<string, ObjectiveClause>();
  const facets: ObjectiveFacet[] = [];
  const pending = new Set<string>();
  const prerequisites = intent.prerequisiteConceptIds.filter(
    (id) =>
      context.topics.some((t) => t.id === id) && !blockedTopic(context, id),
  );
  for (const { text, command } of bounded) {
    const id = objectiveKey("clause", [
      normalizeObjective(command || text),
      source,
    ]);
    if (clauses.has(id)) continue;
    clauses.set(id, { id, text, source });
    const draft = parseFacet(command, topic, openCausalScope);
    const resolution = draft && objectiveConcepts(context, draft.criteria);
    if (
      !draft ||
      !resolution ||
      resolution.unresolved ||
      facets.length >= 8 ||
      text.length > 500 ||
      draft.criteria.some(
        (c) =>
          c.requirement.length > 500 ||
          c.conditions.some((v) => v.length > 200),
      ) ||
      prerequisites.length !== intent.prerequisiteConceptIds.length ||
      prerequisites.length > 20
    ) {
      pending.add(id);
      continue;
    }
    const semanticCriteria = draft.criteria.map((c) => [
      normalizeObjective(c.subject),
      c.relation,
      normalizeObjective(c.object ?? ""),
      c.conditions.map(normalizeObjective).sort(),
      c.evidenceKind,
    ]);
    const facetId = objectiveKey("facet", [draft.role, semanticCriteria]);
    const criteria = draft.criteria.map((c, i) => ({
      ...c,
      id: objectiveKey("criterion", [facetId, semanticCriteria[i]]),
    }));
    const existing = facets.find((f) => f.id === facetId);
    if (existing) {
      existing.clauseIds.push(id);
      if (draft.provisional) pending.add(id);
      continue;
    }
    if (draft.provisional) pending.add(id);
    facets.push({
      id: facetId,
      outcome: text,
      role: draft.role,
      priority: "essential",
      clauseIds: [id],
      criteria,
      afterFacetIds: [],
      confirmedPrerequisiteConceptIds: prerequisites.slice(0, 20),
      targetConceptIds: resolution.ids,
    });
  }
  const order = {
    definition: 0,
    comparison: 2,
    mechanism: 1,
    example: 3,
    evidence: 4,
    limitation: 5,
    application: 6,
  };
  facets.sort(
    (a, b) =>
      order[a.role] - order[b.role] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const definition = facets.find(
    (f) =>
      f.role === "definition" && f.clauseIds.some((id) => !pending.has(id)),
  );
  if (definition)
    for (const facet of facets)
      if (facet.role !== "definition") facet.afterFacetIds = [definition.id];
  const sessionFacetIds: string[] = [];
  let minutes = intent.estimatedMinutes;
  for (const facet of facets) {
    const cost = facetMinutes(facet.role);
    if (
      cost > minutes ||
      facet.clauseIds.every((id) => pending.has(id)) ||
      facet.afterFacetIds.some((id) => !sessionFacetIds.includes(id))
    )
      continue;
    sessionFacetIds.push(facet.id);
    minutes -= cost;
  }
  const objectiveId = objectiveKey("objective", [
    intent.userId,
    [...intent.topicIds].sort(),
    intent.mode,
    [...clauses.keys()].sort(),
  ]);
  const immutable = {
    objectiveId,
    policyVersion,
    profileVersion: intent.profileVersion,
    mode: intent.mode,
    learnerDepth: context.effective.content.depth?.value ?? "unknown",
    priorEvidenceIds: [...new Set(intent.evidenceIds)].sort(),
    clauses: [...clauses.values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    ),
    facets,
    sessionFacetIds,
    pendingClauseIds: [...pending].sort(),
    minutes: intent.estimatedMinutes,
    planningState: sessionFacetIds.length
      ? ("assessable" as const)
      : ("needs-clarification" as const),
  };
  const intentId = objectiveKey("intent", [
    intent.userId,
    immutable,
    [...intent.prerequisiteConceptIds].sort(),
    [...intent.knownConceptIds].sort(),
    [...intent.targetConceptIds].sort(),
  ]);
  const plan = ObjectivePlan.parse({
    ...immutable,
    intentId,
    planVersion: objectiveKey("objective-plan", [intentId, immutable]),
  });
  return { intent: { ...intent, id: intentId }, plan };
}
