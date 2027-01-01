import type {
  ExplorationCandidate,
  LearnerProfile,
  Topic,
} from "@baymax/contracts/user-preference-engine";
import { activeContext } from "../../temporal/domain/temporal.ts";
const words = (t: Topic) =>
  new Set(
    [t.label, ...t.aliases]
      .join(" ")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        (w) =>
          w.length >= 3 &&
          !["the", "and", "for", "with", "about", "system", "systems"].includes(
            w,
          ),
      ),
  );
export function topicBlocked(
  id: string,
  profile: LearnerProfile,
  registry: Map<string, Topic>,
) {
  const exclusions = new Set(
    profile.preferences
      .filter(
        (p) =>
          p.origin === "explicit" &&
          p.status === "active" &&
          p.value === "excluded",
      )
      .map((p) => p.topicId),
  );
  for (
    let t = registry.get(id);
    t;
    t = t.parentId ? registry.get(t.parentId) : undefined
  )
    if (exclusions.has(t.id)) return true;
  return false;
}
function root(id: string, registry: Map<string, Topic>) {
  let t = registry.get(id);
  while (t?.parentId) {
    const parent = registry.get(t.parentId);
    if (!parent) break;
    t = parent;
  }
  return t?.id ?? id;
}
export class CuriosityModeler {
  discover(
    profile: LearnerProfile,
    topics: Topic[],
    asOf: string,
    fresh: (ids: string[]) => boolean,
  ): ExplorationCandidate[] {
    const registry = new Map(topics.map((t) => [t.id, t]));
    const blocked = (id: string) => topicBlocked(id, profile, registry);
    const anchors = new Map<string, string[]>();
    for (const p of profile.preferences)
      if (
        p.status === "active" &&
        p.value === "interested" &&
        !blocked(p.topicId) &&
        (p.origin === "explicit" || fresh(p.evidenceIds))
      )
        anchors.set(p.topicId, p.evidenceIds);
    const temporal = activeContext(profile, asOf, blocked);
    for (const c of temporal.context)
      if (c.topicId && !anchors.has(c.topicId))
        anchors.set(c.topicId, c.evidenceIds);
    const candidates = new Map<string, ExplorationCandidate>();
    const excluded = new Set(
      profile.preferences
        .filter((p) => p.origin === "explicit")
        .map((p) => p.topicId),
    );
    const add = (
      anchor: Topic,
      candidate: Topic,
      relationship: ExplorationCandidate["relationship"],
      reason: string,
      score: number,
      linkEvidence: string[] = [],
    ) => {
      if (
        candidate.id === anchor.id ||
        anchors.has(candidate.id) ||
        excluded.has(candidate.id) ||
        blocked(candidate.id)
      )
        return;
      const history = profile.exploration.find(
        (h) => h.topicId === candidate.id,
      );
      if (history?.rating === "not-interesting" || history?.rating === "skip")
        return;
      const evidenceIds = [
        ...new Set([
          ...(anchors.get(anchor.id) || []),
          ...linkEvidence,
          ...(history?.evidenceIds || []),
        ]),
      ];
      const adjusted = score + (history?.rating === "interesting" ? 1 : 0);
      const existing = candidates.get(candidate.id);
      if (!existing || existing.score < adjusted)
        candidates.set(candidate.id, {
          topicId: candidate.id,
          label: candidate.label,
          anchorTopicId: anchor.id,
          relationship,
          reason,
          score: adjusted,
          evidenceIds,
        });
    };
    for (const [id] of anchors) {
      const anchor = registry.get(id);
      if (!anchor) continue;
      const tokens = words(anchor);
      for (const other of topics) {
        if (anchor.parentId === other.id)
          add(
            anchor,
            other,
            "parent",
            other.label + " is the parent of " + anchor.label,
            3,
          );
        else if (other.parentId === anchor.id)
          add(
            anchor,
            other,
            "child",
            other.label + " is a concept under " + anchor.label,
            4,
          );
        else if (anchor.parentId && anchor.parentId === other.parentId)
          add(
            anchor,
            other,
            "sibling",
            "Shares a parent with " + anchor.label,
            3,
          );
        else {
          const common = [...words(other)].filter((w) => tokens.has(w));
          if (common.length)
            add(
              anchor,
              other,
              "label-overlap",
              "Shared label or alias terms: " + common.join(", "),
              1 + Math.min(1, common.length / 3),
            );
        }
      }
      for (const link of profile.explorationLinks) {
        const otherId =
          link.fromTopicId === id
            ? link.toTopicId
            : link.toTopicId === id
              ? link.fromTopicId
              : undefined;
        const other = otherId ? registry.get(otherId) : undefined;
        if (other)
          add(anchor, other, "related", link.reason, 5, link.evidenceIds);
      }
    }
    const sorted = [...candidates.values()].sort(
      (a, b) => b.score - a.score || a.topicId.localeCompare(b.topicId),
    );
    const diverse: ExplorationCandidate[] = [],
      rest: ExplorationCandidate[] = [],
      roots = new Set<string>();
    for (const c of sorted) {
      const domain = root(c.topicId, registry);
      if (roots.has(domain)) rest.push(c);
      else {
        roots.add(domain);
        diverse.push(c);
      }
    }
    return [...diverse, ...rest].slice(0, 50);
  }
}
export function effectiveExploration(
  profile: LearnerProfile,
  activeAnchors: Set<string>,
  blocked: (id: string) => boolean,
) {
  const budget = Math.floor(
    (profile.explorationBudget.editionSize *
      profile.explorationBudget.percent) /
      100,
  );
  const explicit = new Set(
    profile.preferences
      .filter((p) => p.origin === "explicit")
      .map((p) => p.topicId),
  );
  return profile.explorationCandidates
    .filter(
      (c) =>
        activeAnchors.has(c.anchorTopicId) &&
        !activeAnchors.has(c.topicId) &&
        !explicit.has(c.topicId) &&
        !blocked(c.topicId) &&
        !profile.exploration.some(
          (h) =>
            h.topicId === c.topicId &&
            ["skip", "not-interesting"].includes(h.rating),
        ),
    )
    .slice(0, budget);
}
