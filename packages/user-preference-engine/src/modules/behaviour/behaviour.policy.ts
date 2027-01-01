import type {
  BehaviourSignal,
  LearnerProfile,
  IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
type Interaction = Extract<IntelligenceEvent, { type: "interaction.observed" }>;
const normalize = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const weight: Record<Interaction["action"], number> = {
  opened: 0,
  skipped: 0,
  completed: 0.65,
  saved: 1,
  useful: 1,
  "not-useful": -1,
  "too-basic": 0,
  "too-advanced": 0,
};
const rank: Record<Interaction["action"], number> = {
  opened: 0,
  skipped: 0,
  completed: 1,
  saved: 2,
  useful: 3,
  "not-useful": 3,
  "too-basic": 3,
  "too-advanced": 3,
};
const round = (x: number) => Math.round(x * 1000) / 1000;
type Sample = { id: string; value: number; rank: number; time: string };
type Bucket = {
  dimension: BehaviourSignal["dimension"];
  key: string;
  label: string;
  samples: Map<string, Sample>;
};
export class BehaviourAnalyzer {
  analyze(events: Interaction[], at: string): BehaviourSignal[] {
    const buckets = new Map<string, Bucket>();
    function add(
      dimension: BehaviourSignal["dimension"],
      key: string,
      label: string,
      event: Interaction,
      value: number,
      priority: number,
    ) {
      if (!value) return;
      const full = dimension + ":" + key;
      let bucket = buckets.get(full);
      if (!bucket) {
        bucket = { dimension, key, label, samples: new Map() };
        buckets.set(full, bucket);
      }
      const sample = {
        id: event.id,
        value,
        rank: priority,
        time: event.occurredAt,
      };
      const existing = bucket.samples.get(event.contentId);
      // Only the strongest latest observation for each distinct content item counts.
      if (
        !existing ||
        priority > existing.rank ||
        (priority === existing.rank &&
          Date.parse(sample.time) >= Date.parse(existing.time))
      )
        bucket.samples.set(event.contentId, sample);
    }
    for (const e of events) {
      if (e.metadata.scope === "temporary") continue;
      const value = weight[e.action];
      add("topic", e.topicId, e.topicId, e, value, rank[e.action]);
      if (e.metadata.source) {
        const source = e.metadata.source;
        add(
          "source",
          source.kind + ":" + normalize(source.name),
          source.name,
          e,
          value,
          rank[e.action],
        );
      }
      if (e.metadata.format)
        add(
          "format",
          e.metadata.format,
          e.metadata.format,
          e,
          value,
          rank[e.action],
        );
      if (e.action === "too-basic" || e.action === "too-advanced")
        add(
          "depth",
          e.topicId,
          e.topicId,
          e,
          e.action === "too-basic" ? 1 : -1,
          3,
        );
    }
    return [...buckets.values()]
      .map((b) => {
        const samples = [...b.samples.values()];
        const n = samples.length;
        const strength = round(samples.reduce((a, s) => a + s.value, 0) / n);
        const confidence = round(Math.min(1, n / 5) * Math.abs(strength));
        const eligible =
          n >= 3 && Math.abs(strength) >= 0.6 && confidence >= 0.35;
        const recommendation: BehaviourSignal["recommendation"] = eligible
          ? b.dimension === "depth"
            ? strength > 0
              ? "advanced"
              : "introductory"
            : strength > 0
              ? "prefer"
              : "deprioritize"
          : "observe";
        return {
          dimension: b.dimension,
          key: b.key,
          label: b.label,
          strength,
          confidence,
          samples: n,
          recommendation,
          evidenceIds: samples.map((s) => s.id),
          updatedAt: at,
        };
      })
      .sort((a, b) =>
        (a.dimension + ":" + a.key).localeCompare(b.dimension + ":" + b.key),
      );
  }
}
export function applyBehaviour(
  profile: LearnerProfile,
  events: Interaction[],
  at: string,
) {
  profile.behaviour = new BehaviourAnalyzer().analyze(events, at);
  const ignored = new Set(
    profile.behaviourCorrections
      .filter((c) => c.ignored)
      .map((c) => c.dimension + ":" + c.key),
  );
  // Re-compute only the preferences created by this engine, never explicit or externally proposed preferences.
  profile.preferences = profile.preferences.filter(
    (p) => p.method !== "behaviour" || p.origin === "explicit",
  );
  for (const signal of profile.behaviour) {
    if (
      signal.dimension !== "topic" ||
      signal.recommendation !== "prefer" ||
      ignored.has("topic:" + signal.key) ||
      profile.preferences.some((p) => p.topicId === signal.key)
    )
      continue;
    profile.preferences.push({
      topicId: signal.key,
      value: "interested",
      origin: "inferred",
      confidence: signal.confidence,
      evidenceIds: signal.evidenceIds,
      updatedAt: at,
      status: "active",
      priority: "normal",
      mode: "learn",
      method: "behaviour",
    });
  }
  profile.preferences.sort((a, b) => a.topicId.localeCompare(b.topicId));
}
export function effectiveBehaviour(
  profile: LearnerProfile,
  blocked: (id: string) => boolean,
) {
  const ignored = new Set(
    profile.behaviourCorrections
      .filter((c) => c.ignored)
      .map((c) => c.dimension + ":" + c.key),
  );
  return profile.behaviour.filter((s) => {
    if (
      s.recommendation === "observe" ||
      ignored.has(s.dimension + ":" + s.key)
    )
      return false;
    if (
      (s.dimension === "topic" || s.dimension === "depth") &&
      (blocked(s.key) ||
        profile.preferences.some(
          (p) =>
            p.topicId === s.key &&
            p.origin === "explicit" &&
            p.status !== "active",
        ))
    )
      return false;
    if (
      s.dimension === "topic" &&
      profile.preferences.some(
        (p) => p.topicId === s.key && p.origin === "explicit",
      )
    )
      return false;
    if (
      s.dimension === "source" &&
      profile.sourcePreferences.some(
        (p) => p.sourceKind + ":" + normalize(p.source) === s.key,
      )
    )
      return false;
    if (
      s.dimension === "format" &&
      profile.contentPreferences.formats !== undefined
    )
      return false;
    if (
      s.dimension === "depth" &&
      profile.contentPreferences.depth?.value != null
    )
      return false;
    return true;
  });
}
