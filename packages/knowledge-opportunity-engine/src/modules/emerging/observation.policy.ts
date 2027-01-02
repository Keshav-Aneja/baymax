import {
  EmergingResult,
  type EmergingProvider,
  type EmergingSignal,
} from "@baymax/contracts/knowledge-opportunities";
import { projectKey, resourceUrl } from "./lineage.policy.ts";
export function validateEmergingResult(
  provider: EmergingProvider,
  expected: "feed-ids" | "signals",
  limit: number,
  raw: unknown,
): EmergingResult {
  const result = EmergingResult.parse(raw);
  if (result.kind === "feed-ids") {
    if (
      provider !== "hackernews" ||
      expected !== "feed-ids" ||
      result.ids.length > limit
    )
      throw Error("Unexpected feed response");
    return { kind: "feed-ids", ids: [...new Set(result.ids)] };
  }
  if (expected === "feed-ids") throw Error("Expected feed identifiers");
  if (result.signals.length > limit)
    throw Error("Provider exceeded requested result limit");
  const unique = new Map<string, EmergingSignal>();
  for (const signal of result.signals) {
    if (
      signal.provider !== provider ||
      resourceUrl(signal.targetUrl) !== signal.targetUrl ||
      projectKey(signal.targetUrl) !== signal.projectKey
    )
      throw Error("Invalid emerging signal identity");
    const previous = unique.get(signal.sourceId);
    if (previous && previous.targetUrl !== signal.targetUrl)
      throw Error("Conflicting source identifier");
    unique.set(signal.sourceId, signal);
  }
  return { kind: "signals", signals: [...unique.values()] };
}
