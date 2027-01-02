import type {
  SessionSearchFocus,
  SessionResource,
} from "@baymax/contracts/knowledge-opportunities/session-research";

function phrase(text: string) {
  return (
    " " +
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " "
  );
}
/** Exact normalized phrase matching. Named aliases are explicit and
 * multiword technical relationships carry more weight than single words. */
export function phraseWeight(text: string, terms: readonly string[]) {
  const haystack = phrase(text);
  return terms.reduce((score, term) => {
    const needle = phrase(term);
    if (needle.trim().length === 0 || !haystack.includes(needle)) return score;
    const words = needle.trim().split(" ").length;
    return score + Math.min(6, words * 2);
  }, 0);
}
function sourceText(resource: SessionResource) {
  return resource.title + " " + resource.url;
}
export function metadataLeadFit(
  resource: SessionResource,
  focus?: SessionSearchFocus,
) {
  if (!focus) return { matched: true, weight: 0, subjectOnly: false };
  const text = sourceText(resource);
  const subject = phraseWeight(text, focus.subjectTerms);
  const intent = phraseWeight(text, focus.intentTerms);
  const avoided = phraseWeight(text, focus.avoidLeadTerms ?? []);
  const preferred = phraseWeight(text, focus.preferredSourceTerms ?? []);
  if (avoided > 0 || subject === 0)
    return { matched: false, weight: 0, subjectOnly: false };
  const url = new URL(resource.url);
  const documentation =
    url.hostname.startsWith("docs.") ||
    /(?:^|\/)(?:docs|documentation|reference|api)(?:\/|$)/i.test(url.pathname);
  // A subject-specific docs index is a useful uncertain navigation lead,
  // never proof that its indexed text contains the requested relationship.
  const subjectOnly =
    intent === 0 &&
    documentation &&
    (!focus.preferredSourceTerms?.length || preferred > 0);
  return {
    matched: intent > 0 || subjectOnly,
    weight: subject * 2 + intent * 8 + preferred * 4 + (subjectOnly ? -100 : 0),
    subjectOnly,
  };
}
export function candidateFit(
  resource: SessionResource,
  focus?: SessionSearchFocus,
) {
  if (resource.kind !== "candidate" || !focus) return 0;
  const metadataSubject = phraseWeight(
    sourceText(resource),
    focus.subjectTerms,
  );
  const metadataIntent = phraseWeight(sourceText(resource), focus.intentTerms);
  const scores = resource.passages.map(
    (p) =>
      phraseWeight(p.text, focus.intentTerms) * 8 +
      phraseWeight(p.text, focus.subjectTerms) * 2,
  );
  const preferred = phraseWeight(
    sourceText(resource),
    focus.preferredSourceTerms ?? [],
  );
  // A current admitted candidate about the explicitly selected workload
  // outranks a generic alternative, but only after criterion passage matching.
  const selected = phraseWeight(
    sourceText(resource),
    focus.selectedWorkloadTerms ?? [],
  );
  return (
    (selected > 0 ? 5000 : 0) +
    preferred * 100 +
    Math.max(0, ...scores) * 3 +
    scores.reduce((sum, s) => sum + s, 0) +
    metadataSubject * 3 +
    metadataIntent * 3
  );
}
export function focusedLocalQuery(focus: SessionSearchFocus) {
  return [...focus.subjectTerms.slice(0, 4), ...focus.intentTerms.slice(0, 5)]
    .join(" ")
    .slice(0, 300);
}
