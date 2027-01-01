import { validateCandidateDocument } from "./document.validators.ts";
import {
  type DocumentInput as Document,
  type Source,
} from "@baymax/contracts/knowledge-opportunities";
import type { CrossrefResult } from "./crossref.validators.ts";

function publishedAt(parts: number[] | undefined): string | undefined {
  const year = parts?.[0];
  if (!year) return undefined;
  const date = new Date(Date.UTC(year, (parts?.[1] ?? 1) - 1, parts?.[2] ?? 1));
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}
export function crossrefDocuments(
  result: CrossrefResult,
  source: Source,
): Document[] {
  return result.message.items.flatMap((item) => {
    const at = publishedAt(item.published?.["date-parts"][0]);
    const parsed = validateCandidateDocument({
      canonicalUrl: "https://doi.org/" + item.DOI,
      doi: item.DOI,
      externalId: item.DOI,
      title: item.title[0]?.slice(0, 500),
      type: "research_paper",
      access: source.definition.access,
      authors: item.author
        .slice(0, 50)
        .map((author) =>
          [author.given, author.family].filter(Boolean).join(" ").slice(0, 200),
        )
        .filter(Boolean),
      references: item.reference
        .flatMap((ref) => (ref.DOI ? ["https://doi.org/" + ref.DOI] : []))
        .slice(0, 50),
      ...(at ? { publishedAt: at } : {}),
    });
    return parsed.success ? [parsed.data] : [];
  });
}
