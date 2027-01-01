import type {
  IntelligenceEvent,
  LearnerProfile,
} from "@baymax/contracts/user-preference-engine";
type Observation = {
  event: Extract<IntelligenceEvent, { type: "interaction.observed" }>;
  recordedAt: string;
};
const hour = 3600000;
export class ActiveFocusAnalyzer {
  analyze(profile: LearnerProfile, records: Observation[], now: string) {
    const cutoff = Date.parse(now) - 48 * hour,
      groups = new Map<string, Map<string, Observation>>();
    for (const r of records) {
      if (
        Date.parse(r.recordedAt) < cutoff ||
        !["completed", "saved", "useful"].includes(r.event.action)
      )
        continue;
      const group =
        groups.get(r.event.topicId) || new Map<string, Observation>();
      group.set(r.event.contentId, r);
      groups.set(r.event.topicId, group);
    }
    for (const [topicId, group] of groups) {
      if (group.size < 2) continue;
      const key = "auto-" + topicId;
      const previous = profile.context.find((c) => c.key === key);
      if (previous?.status === "cleared" || previous?.origin === "explicit")
        continue;
      const evidence = [...group.values()];
      const newest = Math.max(...evidence.map((x) => Date.parse(x.recordedAt)));
      profile.context = profile.context.filter((c) => c.key !== key);
      profile.context.push({
        key,
        kind: "focus",
        label: topicId,
        topicId,
        origin: "inferred",
        status: "active",
        expiresAt: new Date(newest + 48 * hour).toISOString(),
        updatedAt: new Date(newest).toISOString(),
        evidenceIds: evidence.map((x) => x.event.id),
      });
    }
  }
}
export function activeContext(
  profile: LearnerProfile,
  asOf: string,
  blocked: (id: string) => boolean,
) {
  const active = profile.context.filter(
    (c) =>
      c.status === "active" &&
      Date.parse(c.expiresAt) > Date.parse(asOf) &&
      Date.parse(c.updatedAt) <= Date.parse(asOf) &&
      (!c.topicId || !blocked(c.topicId)),
  );
  const ordered = [...active].sort(
    (a, b) =>
      Number(b.origin === "explicit") - Number(a.origin === "explicit") ||
      Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
      a.key.localeCompare(b.key),
  );
  const session = ordered.find(
    (c) => c.kind === "session" && c.origin === "explicit",
  );
  const depth = ordered.find(
    (c) =>
      c.kind === "session" &&
      c.depthOverride !== undefined &&
      c.origin === "explicit",
  );
  return {
    context: ordered,
    focusPriorities: [
      ...new Set(ordered.flatMap((c) => (c.topicId ? [c.topicId] : []))),
    ],
    learningBudgetMinutes: session?.budgetMinutes ?? null,
    depthOverride: depth?.depthOverride
      ? {
          value: depth.depthOverride,
          evidenceIds: depth.evidenceIds,
          updatedAt: depth.updatedAt,
        }
      : undefined,
  };
}
export function inferenceFresh(evidenceTimes: string[], asOf: string) {
  const mostRecent = Math.max(...evidenceTimes.map((t) => Date.parse(t)));
  return (
    Number.isFinite(mostRecent) &&
    mostRecent <= Date.parse(asOf) &&
    Date.parse(asOf) - mostRecent < 30 * 24 * hour
  );
}
