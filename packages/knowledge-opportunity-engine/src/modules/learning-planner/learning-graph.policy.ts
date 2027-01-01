import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  Prerequisite,
  PrerequisiteInput,
} from "@baymax/contracts/knowledge-opportunities";

export function topicWithin(
  context: LearnerContext,
  childId: string,
  parentId: string,
): boolean {
  const seen = new Set<string>();
  let id: string | undefined = childId;
  while (id && !seen.has(id)) {
    if (id === parentId) return true;
    seen.add(id);
    id = context.topics.find((topic) => topic.id === id)?.parentId;
  }
  return false;
}
export function blockedTopic(context: LearnerContext, id: string): boolean {
  return context.effective.exclusions.some((excluded) =>
    topicWithin(context, id, excluded),
  );
}
export function prerequisiteOrder(
  edges: readonly Prerequisite[],
  target: string,
): string[] {
  const seen = new Set<string>(),
    output: string[] = [];
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    for (const edge of edges.filter((item) => item.targetConceptId === id))
      visit(edge.prerequisiteConceptId);
    output.push(id);
  }
  visit(target);
  return output.filter((id) => id !== target);
}
export function validatePrerequisite(
  context: LearnerContext,
  edges: readonly Prerequisite[],
  input: PrerequisiteInput,
): boolean {
  const { targetConceptId, prerequisiteConceptId } = input;
  const known = (id: string) =>
    context.topics.some((topic) => topic.id === id && topic.kind === "concept");
  return (
    targetConceptId !== prerequisiteConceptId &&
    known(targetConceptId) &&
    known(prerequisiteConceptId) &&
    !blockedTopic(context, targetConceptId) &&
    !blockedTopic(context, prerequisiteConceptId) &&
    !prerequisiteOrder(edges, prerequisiteConceptId).includes(targetConceptId)
  );
}
