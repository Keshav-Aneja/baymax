import type {
  DocumentInput,
  GatewaySearchResult,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import { canonicalUrl } from "../sources/source.policy.ts";

export function uniqueCandidates(
  documents: readonly DocumentInput[],
  limit: number,
): DocumentInput[] {
  const unique = new Map<string, DocumentInput>();
  for (const document of documents) {
    const url = canonicalUrl(document.canonicalUrl);
    if (!unique.has(url))
      unique.set(url, { ...document, canonicalUrl: url, access: "private" });
    if (unique.size >= limit) break;
  }
  return [...unique.values()];
}
export function searchStatus(
  executions: readonly ToolExecution[],
): GatewaySearchResult["status"] {
  const succeeded = executions.filter(
    (item) => item.status === "succeeded",
  ).length;
  if (succeeded === executions.length) return "succeeded";
  if (succeeded > 0) return "partial";
  return executions.every((item) => item.status === "deferred")
    ? "deferred"
    : "failed";
}

export function asDiscoveryReference(candidate: DocumentInput): DocumentInput {
  // Drop provider snippets even if an adapter accidentally passed them through.
  const metadata = { ...candidate };
  delete metadata.description;
  return { ...metadata, discoveryOnly: true };
}
