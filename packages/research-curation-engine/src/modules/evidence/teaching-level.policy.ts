import type { KnowledgeAtom } from "@baymax/contracts/research-curation";
const definition =
  /^(?:a |an |the )?[\p{L}\p{N}][\p{L}\p{N}\s-]{1,80}\s+(?:is|are|means|refers to)\s+/iu;
const notation = /[∑∫∂√∞≠≤≥∇αβγ]|[A-Za-z]\s*[=<>]\s*\d/u;
// Acronyms and exact code identifiers are recognized syntax, not
// a guess that every long word is difficult. Ignore an explicitly expanded term.
export function unexplainedNotation(value: string) {
  const tokens =
    value.match(
      /\b(?:[A-Z][A-Z0-9]{2,}|[a-z]+[A-Z][A-Za-z0-9]+|[a-z]+_[a-z0-9_]+)\b/g,
    ) ?? [];
  return [...new Set(tokens)].filter(
    (t) => !new RegExp("\\(\\s*" + t + "\\s*\\)").test(value),
  );
}
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** Content-only estimate; it cannot infer that a research run's effort or
 * learner's interest changes the actual difficulty. Advanced needs review. */
export function contentLevel(
  statement: string,
): KnowledgeAtom["difficulty"] | "unknown" {
  const value = statement.trim();
  if (!value || words(value) < 4) return "unknown";
  if (notation.test(value)) return "technical";
  const specialized = unexplainedNotation(value);
  if (new Set(specialized.map((t) => t.toLowerCase())).size >= 2)
    return "technical";
  if (definition.test(value) && words(value) <= 32 && specialized.length === 0)
    return "introductory";
  return "intermediate";
}
