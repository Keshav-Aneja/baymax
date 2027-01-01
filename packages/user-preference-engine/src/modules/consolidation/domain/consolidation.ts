import type {
  CompactContext,
  ConsolidationReport,
  LearnerContext,
  LearnerProfile,
  Topic,
} from "@baymax/contracts/user-preference-engine";
import { applyBehaviour } from "../../behaviour/domain/behaviour.ts";
import { inferenceFresh } from "../../temporal/domain/temporal.ts";
import { topicBlocked } from "../../exploration/domain/exploration.ts";

import type { IntelligenceEvent } from "@baymax/contracts/user-preference-engine";
type Interaction = Extract<IntelligenceEvent, { type: "interaction.observed" }>;
export class ProfileConsolidator {
  consolidate(
    profile: LearnerProfile,
    previous: LearnerProfile | undefined,
    topics: Topic[],
    recent: Interaction[],
    evidenceTimes: (ids: string[]) => string[],
    at: string,
    eventId: string,
  ): ConsolidationReport {
    const before = profile.preferences
      .filter((p) => p.origin === "inferred")
      .map((p) => p.topicId);
    // Historical evidence is not deleted: only the current projection is recalibrated.
    profile.preferences = profile.preferences.filter(
      (p) =>
        p.origin === "explicit" ||
        inferenceFresh(evidenceTimes(p.evidenceIds), at),
    );
    applyBehaviour(profile, recent, at);
    const stale = before.filter(
      (id) =>
        !profile.preferences.some(
          (p) => p.topicId === id && p.origin === "inferred",
        ),
    );
    const expired = profile.context
      .filter(
        (c) =>
          c.origin === "inferred" &&
          c.status === "active" &&
          Date.parse(c.expiresAt) <= Date.parse(at),
      )
      .map((c) => c.key);
    profile.context = profile.context.filter((c) => !expired.includes(c.key));
    const registry = new Map(topics.map((t) => [t.id, t]));
    const conflicts: ConsolidationReport["conflicts"] = [];
    for (const s of profile.behaviour.filter(
      (s) => s.dimension === "topic" && s.samples >= 3,
    )) {
      if (
        profile.behaviourCorrections.some(
          (c) => c.dimension === "topic" && c.key === s.key && c.ignored,
        )
      )
        continue;
      const p = profile.preferences.find(
        (p) => p.topicId === s.key && p.origin === "explicit",
      );
      const blocking = topicBlocked(s.key, profile, registry);
      if (
        (blocking && s.strength > 0.5) ||
        (p?.value === "interested" &&
          p.status === "active" &&
          s.strength < -0.5)
      ) {
        const explicitEvidence = blocking
          ? profile.preferences
              .filter(
                (x) =>
                  x.origin === "explicit" &&
                  x.value === "excluded" &&
                  x.status === "active" &&
                  isAncestor(x.topicId, s.key, registry),
              )
              .flatMap((x) => x?.evidenceIds ?? [])
          : (p?.evidenceIds ?? []);
        conflicts.push({
          key: "explicit-" + s.key,
          topicId: s.key,
          kind: "explicit-behaviour-conflict",
          message:
            "Observed activity differs from an explicit preference. Keep the user declaration until the user changes it.",
          signalKey: s.key,
          evidenceIds: [...new Set([...explicitEvidence, ...s.evidenceIds])],
        });
      } else if (Math.abs(s.strength) < 0.35)
        conflicts.push({
          key: "mixed-" + s.key,
          topicId: s.key,
          kind: "mixed-evidence",
          message:
            "Recent observations disagree; confidence is low. Do not infer a strong preference.",
          signalKey: s.key,
          evidenceIds: s.evidenceIds,
        });
    }
    for (const g of profile.goals.filter(
      (g) =>
        g.status === "active" && topicBlocked(g.topicId, profile, registry),
    )) {
      const blockers = profile.preferences.filter(
        (p) =>
          p.origin === "explicit" &&
          p.value === "excluded" &&
          p.status === "active" &&
          isAncestor(p.topicId, g.topicId, registry),
      );
      conflicts.push({
        key: "goal-" + g.topicId + "-" + g.mode,
        topicId: g.topicId,
        kind: "goal-excluded",
        message:
          "A learning goal overlaps an excluded topic. The exclusion wins until explicitly reviewed.",
        evidenceIds: [
          ...new Set([
            ...g.evidenceIds,
            ...blockers.flatMap((p) => p.evidenceIds),
          ]),
        ],
      });
    }
    const pKey = (p: LearnerProfile["preferences"][number]) =>
      p.topicId +
      ":" +
      p.origin +
      ":" +
      p.value +
      ":" +
      p.status +
      ":" +
      p.mode +
      ":" +
      p.priority;
    const gKey = (g: LearnerProfile["goals"][number]) =>
      g.topicId + ":" + g.mode + ":" + g.status + ":" + g.objective;
    function changes(current: string[], old: string[]) {
      return [
        ...current
          .filter((x) => !old.includes(x))
          .map((x) => "Added/updated: " + x),
        ...old.filter((x) => !current.includes(x)).map((x) => "Previous: " + x),
      ];
    }
    const interestChanges = changes(
      profile.preferences.map(pKey),
      previous?.preferences.map(pKey) ?? [],
    );
    const goalChanges = changes(
      profile.goals.map(gKey),
      previous?.goals.map(gKey) ?? [],
    );
    const explicit = profile.preferences.filter(
        (p) => p.origin === "explicit" && p.status === "active",
      ).length,
      inferred = profile.preferences.filter(
        (p) => p.origin === "inferred" && p.status === "active",
      ).length;
    const summary =
      explicit +
      " active explicit choices, " +
      inferred +
      " inferred interests, " +
      profile.goals.filter((g) => g.status === "active").length +
      " active goals, " +
      profile.knowledge.length +
      " assessed concepts; " +
      conflicts.length +
      " review items.";
    const evidenceIds = [
      ...new Set([
        eventId,
        ...profile.preferences.flatMap((p) => p.evidenceIds),
        ...profile.goals.flatMap((g) => g.evidenceIds),
        ...profile.knowledge.flatMap((k) => k.evidenceIds),
        ...conflicts.flatMap((c) => c.evidenceIds),
      ]),
    ];
    return {
      at,
      basedOnVersion: profile.version,
      summary,
      staleInferencesRemoved: stale,
      expiredFocusRemoved: expired,
      interestChanges,
      goalChanges,
      conflicts,
      evidenceIds,
    };
  }
}
function isAncestor(
  ancestor: string,
  id: string,
  registry: Map<string, Topic>,
) {
  for (
    let t = registry.get(id);
    t;
    t = t.parentId ? registry.get(t.parentId) : undefined
  )
    if (t.id === ancestor) return true;
  return false;
}
export function compactContext(
  context: LearnerContext,
  limit: number,
): CompactContext {
  const e = context.effective,
    truncated: string[] = [];
  function provenance<T extends { evidenceIds: string[] }>(
    name: string,
    item: T,
  ): T {
    if (item.evidenceIds.length > 5 && !truncated.includes(name + "-evidence"))
      truncated.push(name + "-evidence");
    return { ...item, evidenceIds: item.evidenceIds.slice(-5) };
  }
  function pick<T extends { evidenceIds: string[] }>(name: string, items: T[]) {
    if (items.length > limit) truncated.push(name);
    return items.slice(0, limit).map((item) => provenance(name, item));
  }
  const interests = pick(
    "interests",
    [...e.interests].sort(
      (a, b) =>
        Number(b.origin === "explicit") - Number(a.origin === "explicit") ||
        ["low", "normal", "high"].indexOf(b.priority) -
          ["low", "normal", "high"].indexOf(a.priority) ||
        b.confidence - a.confidence,
    ),
  );
  const goals = pick("goals", e.goals),
    sources = pick(
      "sources",
      e.sources.filter((s) => s.value !== "exclude"),
    ),
    excludedSources = e.sources
      .filter((s) => s.value === "exclude")
      .map((x) => provenance("excluded-sources", x));
  const knowledge = pick("knowledge", e.knowledge).map((k) => ({
      ...k,
      misconceptions: pick(
        "misconceptions",
        k.misconceptions.filter((m) => m.active),
      ),
    })),
    knowledgeGaps = pick("knowledgeGaps", e.knowledgeGaps),
    activeContext = pick("context", e.context),
    exploration = pick("exploration", e.exploration),
    behaviour = pick("behaviour", e.behaviour),
    conflicts = pick(
      "conflicts",
      context.profile.consolidation?.conflicts ?? [],
    );
  const restricted = context.profile.preferences.filter(
    (p) =>
      p.origin === "explicit" &&
      (p.status !== "active" || p.value !== "interested"),
  );
  const ids = new Set([
    ...interests.map((x) => x.topicId),
    ...goals.map((x) => x.topicId),
    ...e.exclusions,
    ...restricted.map((x) => x.topicId),
    ...knowledge.map((x) => x.conceptId),
    ...knowledgeGaps.map((x) => x.conceptId),
    ...activeContext.flatMap((x) => (x.topicId ? [x.topicId] : [])),
    ...e.focusPriorities,
    ...exploration.flatMap((x) => [x.topicId, x.anchorTopicId]),
    ...behaviour
      .filter((x) => x.dimension === "topic" || x.dimension === "depth")
      .map((x) => x.key),
    ...conflicts.map((x) => x.topicId),
  ]);
  const registry = new Map(context.topics.map((t) => [t.id, t]));
  for (const id of [...ids]) {
    let t = registry.get(id);
    while (t?.parentId) {
      ids.add(t.parentId);
      t = registry.get(t.parentId);
    }
  }
  const restrictedTopics = context.topics.filter(
    (t) =>
      restricted.some((p) => p.topicId === t.id) || e.exclusions.includes(t.id),
  );
  const evidenceIds = [
    ...new Set(
      [
        ...interests,
        ...goals,
        ...sources,
        ...excludedSources,
        ...restricted.map((x) => provenance("restrictions", x)),
        ...knowledge,
        ...knowledgeGaps,
        ...activeContext,
        ...exploration,
        ...behaviour,
        ...conflicts,
        ...Object.values(e.content),
        e.explorationBudget,
      ].flatMap((x) => x?.evidenceIds ?? []),
    ),
  ];
  return {
    contractVersion: context.contractVersion,
    profileVersion: context.profile.version,
    summary:
      "Current effective context: " +
      e.interests.length +
      " interests, " +
      e.goals.length +
      " goals, " +
      e.knowledgeGaps.length +
      " knowledge gaps.",
    exclusions: e.exclusions,
    excludedSources,
    restrictedTopicIds: restricted.map((p) => p.topicId),
    restrictedTopics,
    interests,
    goals,
    sources,
    content: e.content,
    knowledge,
    knowledgeGaps,
    context: activeContext,
    focusPriorities: e.focusPriorities,
    learningBudgetMinutes: e.learningBudgetMinutes,
    exploration,
    explorationBudget: e.explorationBudget,
    behaviour,
    conflicts,
    truncated,
    topics: context.topics.filter((t) => ids.has(t.id)),
    evidenceIds,
  };
}
