import type {
  ObjectiveClass,
  ResearchCapability,
  RoutingTelemetry,
  ToolProvider,
} from "@baymax/contracts/knowledge-opportunities";
type Candidate = { provider: ToolProvider; capability: ResearchCapability };
export function orderEquivalentProviders<T extends Candidate>(
  values: readonly T[],
  objective: ObjectiveClass,
  history: readonly RoutingTelemetry[],
): T[] {
  const result = [...values];
  // Compare providers only within the same capability and only when both have enough completed observations.
  const row = (p: T) =>
    history.find(
      (h) =>
        h.class === objective &&
        h.provider === p.provider &&
        h.capability === p.capability &&
        h.attempts >= 5 &&
        h.calls >= 5 &&
        h.uncertain === 0,
    );
  const score = (h: RoutingTelemetry) =>
    h.eligibleEvidence / h.calls +
    Math.min(1, h.addedVersions / h.calls) * 0.25 +
    (h.successful / h.attempts) * 0.1;
  for (let i = 0; i < result.length; i++) {
    const a = result[i];
    if (!a) continue;
    const aRow = row(a);
    if (!aRow) continue;
    for (let j = i + 1; j < result.length; j++) {
      const b = result[j];
      if (!b) continue;
      const bRow = row(b);
      if (a.capability !== b.capability || !bRow) continue;
      if (score(bRow) > score(aRow) + 0.15) {
        result[i] = b;
        result[j] = a;
        break;
      }
    }
  }
  return result;
}
