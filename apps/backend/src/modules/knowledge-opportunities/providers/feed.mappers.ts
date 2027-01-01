import { validateCandidateDocument } from "./document.validators.ts";
import {
  type Source,
  type DocumentInput as Document,
} from "@baymax/contracts/knowledge-opportunities";
import type { ParsedFeed } from "./feed.validators.ts";

function iso(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}
function dateFields(published: string | undefined, updated?: string) {
  const publishedAt = iso(published),
    updatedAt = iso(updated);
  return {
    ...(publishedAt ? { publishedAt } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}
export function feedDocuments(feed: ParsedFeed, source: Source): Document[] {
  const type =
    source.definition.kind === "arxiv"
      ? "research_paper"
      : source.definition.kind === "rss" &&
          source.definition.endpoint.includes("substack.com")
        ? "newsletter"
        : "article";
  const access = source.definition.access;
  if (feed.kind === "rss")
    return feed.items.slice(0, 100).flatMap((item) => {
      const parsed = validateCandidateDocument({
        canonicalUrl: item.link,
        title: item.title?.slice(0, 500),
        description: item.description?.slice(0, 8000),
        type,
        access,
        externalId: item.guid?.slice(0, 500),
        authors: [item["dc:creator"] ?? item.author]
          .filter((a): a is string => Boolean(a))
          .map((a) => a.slice(0, 200)),
        ...dateFields(item.pubDate),
      });
      return parsed.success ? [parsed.data] : [];
    });
  return feed.items.slice(0, 100).flatMap((item) => {
    const url =
      item.link.find(
        (link) => link["@_rel"] === "alternate" || link["@_rel"] === undefined,
      )?.["@_href"] ?? item.id;
    const parsed = validateCandidateDocument({
      canonicalUrl: url,
      title: item.title?.slice(0, 500),
      description: item.summary?.slice(0, 8000),
      type,
      access,
      externalId: item.id?.slice(0, 500),
      authors: item.author.slice(0, 50).map((a) => a.name.slice(0, 200)),
      ...dateFields(item.published, item.updated),
    });
    return parsed.success ? [parsed.data] : [];
  });
}
