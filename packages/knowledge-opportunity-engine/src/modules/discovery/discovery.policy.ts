import { OpenAlexId } from "@baymax/contracts/knowledge-opportunities";
import type { Document } from "@baymax/contracts/knowledge-opportunities";

export function tokens(value: string): string[] {
  return [
    ...new Set(
      value
        .normalize("NFKC")
        .toLocaleLowerCase("en-US")
        .match(/[\p{L}\p{N}]{2,}/gu) ?? [],
    ),
  ].slice(0, 32);
}
export function ftsExpression(value: string): string {
  return tokens(value)
    .map((token) => token + ":*")
    .join(" | ");
}
function grams(value: string): Set<string> {
  const text = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 1200);
  const set = new Set<string>();
  for (let i = 0; i + 2 < text.length; i++) set.add(text.slice(i, i + 3));
  return set;
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const value of a) if (b.has(value)) overlap++;
  return overlap / (a.size + b.size - overlap);
}
export function matchComponents(
  query: string,
  document: Document,
  fullText: boolean,
) {
  const terms = tokens(query),
    documentWords = new Set(
      tokens(
        document.content.title + " " + (document.content.description ?? ""),
      ),
    );
  const covered =
    terms.filter((term) => documentWords.has(term)).length /
    Math.max(1, terms.length);
  const similarity = jaccard(grams(query), grams(document.content.title));
  return {
    fullText,
    tokenCoverage: covered,
    titleSimilarity: similarity,
    score: Math.min(
      1,
      (fullText ? 0.25 : 0) + covered * 0.55 + similarity * 0.2,
    ),
  };
}
export function matchScore(
  query: string,
  document: Document,
  fullText: boolean,
): number {
  return matchComponents(query, document, fullText).score;
}
export function similarTitles(first: Document, second: Document): boolean {
  return (
    first.id !== second.id &&
    jaccard(grams(first.content.title), grams(second.content.title)) >= 0.72
  );
}
export function documentIdentities(document: Document): string[] {
  const id = document.content.doi
    ?.trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .toLowerCase();
  const openAlex = OpenAlexId.safeParse(document.content.externalId);
  return [
    "url:" + document.content.canonicalUrl,
    ...(document.content.discoveryOnly &&
    document.content.type === "research_paper" &&
    openAlex.success
      ? ["url:https://openalex.org/" + openAlex.data]
      : []),
    ...(id ? ["doi:" + id] : []),
    ...(document.content.externalId
      ? ["external:" + document.sourceId + ":" + document.content.externalId]
      : []),
  ];
}

/** Stable code-point tie key, independent of generated database IDs. */
export function stableDocumentCompare(a: Document, b: Document) {
  const compare = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  return (
    compare(a.content.canonicalUrl, b.content.canonicalUrl) ||
    a.version - b.version ||
    compare(a.contentHash, b.contentHash)
  );
}
