import { createHash } from "node:crypto";
import type {
  Document,
  DocumentInput,
  Source,
  SourceInput,
} from "@baymax/contracts/knowledge-opportunities";

export function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
export function userScope(userId: string): string {
  return "user:" + userId;
}
export function canonicalUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  for (const key of Array.from(url.searchParams.keys())) {
    if (key.startsWith("utm_") || key === "fbclid" || key === "gclid")
      url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}
export function defineSource(
  userId: string,
  input: SourceInput,
  at: string,
): Source {
  const definition =
    input.kind === "rss"
      ? { ...input, endpoint: canonicalUrl(input.endpoint) }
      : input.kind === "crossref" && input.targeted
        ? { ...input, access: "private" as const }
        : input;
  const scope = definition.access === "public" ? "public" : userScope(userId);
  const identity =
    definition.kind === "rss"
      ? definition.endpoint
      : definition.kind === "gateway"
        ? definition.provider
        : definition.kind === "manual"
          ? definition.name
          : definition.kind === "crossref" && definition.targeted
            ? "targeted:" + definition.query
            : definition.query;
  return {
    id:
      "source-" +
      digest(scope + ":" + definition.kind + ":" + identity).slice(0, 32),
    scope,
    definition,
    createdAt: at,
    status: "active",
  };
}
export function normalizeDocument(
  userId: string,
  source: Source,
  input: DocumentInput,
  at: string,
): Document {
  const access =
    source.scope === "public"
      ? input.access
      : input.access === "restricted"
        ? "restricted"
        : "private";
  const scope = access === "public" ? "public" : userScope(userId);
  const content: DocumentInput = {
    ...input,
    access,
    canonicalUrl: canonicalUrl(input.canonicalUrl),
  };
  return {
    id: "doc-" + digest(scope + ":" + content.canonicalUrl).slice(0, 32),
    scope,
    sourceId: source.id,
    version: 1,
    contentHash: digest(JSON.stringify(content)),
    discoveredAt: at,
    content,
  };
}
