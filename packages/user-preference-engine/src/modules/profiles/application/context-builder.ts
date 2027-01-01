import {
  contractVersion,
  type LearnerContext,
  type Topic,
} from "@baymax/contracts/user-preference-engine";
import { effectiveExploration } from "../../exploration/domain/exploration.ts";
import {
  activeContext,
  inferenceFresh,
} from "../../temporal/domain/temporal.ts";
import { knowledgeGaps } from "../../knowledge/domain/knowledge.ts";
import { effectiveBehaviour } from "../../behaviour/domain/behaviour.ts";
import type { IntelligenceRepository } from "../../../ports/repository.ts";
export function buildContext(
  repository: IntelligenceRepository,
  userId: string,
  at: string,
  version?: number,
): LearnerContext {
  const profile = repository.profile(userId, at, version);
  // Registry is append-only. Include only referenced topics and their immutable ancestors.
  const registry = new Map(repository.topics().map((t) => [t.id, t]));
  const selected = new Map<string, Topic>();
  for (const id of [
    ...profile.preferences.map((p) => p.topicId),
    ...profile.goals.map((g) => g.topicId),
    ...profile.knowledge.map((k) => k.conceptId),
    ...profile.context.flatMap((c) => (c.topicId ? [c.topicId] : [])),
    ...profile.explorationCandidates.flatMap((c) => [
      c.topicId,
      c.anchorTopicId,
    ]),
    ...profile.explorationLinks.flatMap((l) => [l.fromTopicId, l.toTopicId]),
    ...profile.exploration.map((e) => e.topicId),
    ...profile.behaviour
      .filter((s) => s.dimension === "topic" || s.dimension === "depth")
      .map((s) => s.key),
  ]) {
    let topic = registry.get(id);
    while (topic && !selected.has(topic.id)) {
      selected.set(topic.id, topic);
      topic = topic.parentId ? registry.get(topic.parentId) : undefined;
    }
  }
  const asOf = version === undefined ? at : profile.updatedAt;
  const fresh = (ids: string[]) =>
    inferenceFresh(
      ids.flatMap((id) => {
        const e = repository.findEvidence(userId, id);
        return e && e.profileVersion <= profile.version
          ? [Date.parse(e.recordedAt) > Date.parse(asOf) ? asOf : e.recordedAt]
          : [];
      }),
      asOf,
    );
  const active = profile.preferences.filter(
    (p) =>
      p.status === "active" &&
      (p.origin === "explicit" || fresh(p.evidenceIds)),
  );
  const exclusions = active
    .filter((p) => p.value === "excluded")
    .map((p) => p.topicId);
  // Explicit exclusions also suppress goals within descendant topics.
  const blocked = (id: string) => {
    let t = registry.get(id);
    while (t) {
      if (exclusions.includes(t.id)) return true;
      t = t.parentId ? registry.get(t.parentId) : undefined;
    }
    return false;
  };
  const temporal = activeContext(profile, asOf, blocked);
  const activeConcepts = [
    ...active.filter((p) => p.value === "interested").map((p) => p.topicId),
    ...profile.goals.filter((g) => g.status === "active").map((g) => g.topicId),
  ].filter((id) => registry.get(id)?.kind === "concept" && !blocked(id));
  const anchorIds = new Set([
    ...active
      .filter((p) => p.value === "interested" && !blocked(p.topicId))
      .map((p) => p.topicId),
    ...temporal.focusPriorities,
  ]);
  const effective = {
    exploration: effectiveExploration(profile, anchorIds, blocked),
    explorationBudget: profile.explorationBudget,
    knowledge: profile.knowledge.filter((k) => !blocked(k.conceptId)),
    knowledgeGaps: knowledgeGaps(
      profile,
      activeConcepts,
      version === undefined ? at : profile.updatedAt,
    ).filter((g) => !blocked(g.conceptId)),
    interests: active.filter(
      (p) => p.value === "interested" && !blocked(p.topicId),
    ),
    exclusions,
    goals: profile.goals.filter(
      (g) => g.status === "active" && !blocked(g.topicId),
    ),
    sources: profile.sourcePreferences.filter((p) => p.value !== "neutral"),
    content: {
      ...profile.contentPreferences,
      ...(temporal.depthOverride ? { depth: temporal.depthOverride } : {}),
    },
    behaviour: effectiveBehaviour(profile, blocked).filter((s) =>
      fresh(s.evidenceIds),
    ),
    context: temporal.context,
    focusPriorities: temporal.focusPriorities,
    learningBudgetMinutes: temporal.learningBudgetMinutes,
  };
  const evidenceIds = [
    ...new Set(
      [
        ...profile.preferences,
        ...profile.goals,
        ...profile.sourcePreferences,
        ...Object.values(profile.contentPreferences),
        ...profile.behaviour,
        ...profile.behaviourCorrections,
        ...profile.knowledge,
        ...profile.context,
        ...profile.exploration,
        ...profile.explorationLinks,
        ...profile.explorationCandidates,
        profile.explorationBudget,
        ...(profile.consolidation ? [profile.consolidation] : []),
      ].flatMap((p) => p?.evidenceIds ?? []),
    ),
  ];
  return {
    contractVersion,
    profile,
    topics: [...selected.values()].sort((a, b) => a.id.localeCompare(b.id)),
    evidenceIds,
    effective,
  };
}
