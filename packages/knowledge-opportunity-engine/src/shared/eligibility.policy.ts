import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import { blockedTopic } from "../modules/learning-planner/learning-graph.policy.ts";
function phrase(value: string): string {
  return (
    " " +
    value
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " "
  );
}
export function includesPhrase(text: string, term: string): boolean {
  return term.trim().length > 0 && phrase(text).includes(phrase(term));
}
export function documentAllowed(
  context: LearnerContext,
  document: Document,
  sourceNames: readonly string[],
): boolean {
  const text =
    document.content.title + " " + (document.content.description ?? "");
  const blocked = context.topics
    .filter((topic) => blockedTopic(context, topic.id))
    .flatMap((topic) => [topic.label, ...topic.aliases]);
  if (blocked.some((term) => includesPhrase(text, term))) return false;
  const hostname = new URL(document.content.canonicalUrl).hostname;
  for (const preference of context.effective.sources.filter(
    (source) => source.value === "exclude",
  )) {
    const values =
      preference.sourceKind === "author"
        ? document.content.authors
        : [hostname, ...sourceNames];
    if (
      values.some(
        (value) =>
          includesPhrase(value, preference.source) ||
          includesPhrase(preference.source, value),
      )
    )
      return false;
  }
  return true;
}
