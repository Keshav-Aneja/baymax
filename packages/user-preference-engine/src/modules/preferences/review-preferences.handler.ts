import { createHash } from "node:crypto";
import type {
  LearnerProfile,
  IntelligenceEvent,
  Topic,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import { normalizeTopicName as norm } from "../topics/topic-name.policy.ts";
import type { TopicRegistry } from "../../ports/repository.ts";
async function reviewTopic(
  registry: TopicRegistry,
  name: string,
  create: boolean,
): Promise<Topic> {
  const existing = await registry.resolve(name);
  if (existing) return existing;
  if (!create)
    throw new DomainError({
      kind: "NotFound",
      message: "Unknown topic: " + name,
    });
  const slug = norm(name)
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .replace(/-$/, "");
  const id =
    (slug || "topic") +
    "-" +
    createHash("sha256").update(norm(name)).digest("hex").slice(0, 10);
  return registry.insertTopic({ id, kind: "topic", label: name, aliases: [] });
}
export async function applyReview(
  registry: TopicRegistry,
  profile: LearnerProfile,
  event: Extract<IntelligenceEvent, { type: "preferences.reviewed" }>,
  at: string,
) {
  if (profile.version !== event.expectedVersion)
    throw new DomainError({
      kind: "Conflict",
      message:
        "Profile changed. Review against the latest version before saving.",
    });
  const provenance = { evidenceIds: [event.id], updatedAt: at };
  for (const c of event.changes) {
    if (c.kind === "interest" || c.kind === "interest-status") {
      const topic = await reviewTopic(registry, c.topic, c.kind === "interest");
      const existing = profile.preferences.find((p) => p.topicId === topic.id);
      if (c.kind === "interest-status") {
        if (!existing)
          throw new DomainError({
            kind: "NotFound",
            message: "No interest exists for " + topic.label,
          });
        profile.preferences = profile.preferences.filter(
          (p) => p.topicId !== topic.id,
        );
        profile.preferences.push({
          ...existing,
          origin: "explicit",
          confidence: 1,
          status: c.status,
          ...provenance,
        });
        // Paused/removed interests must not stay active through their linked goals.
        if (c.status !== "active")
          profile.goals = profile.goals.map((g) =>
            g.topicId === topic.id
              ? { ...g, status: c.status, ...provenance }
              : g,
          );
      } else {
        profile.preferences = profile.preferences.filter(
          (p) => p.topicId !== topic.id,
        );
        profile.preferences.push({
          topicId: topic.id,
          value: c.value,
          origin: "explicit",
          confidence: 1,
          status: "active",
          priority: c.priority,
          mode: c.mode,
          ...provenance,
        });
      }
    } else if (c.kind === "goal") {
      const topic = await reviewTopic(registry, c.topic, c.status === "active");
      profile.goals = profile.goals.filter(
        (g) => g.topicId !== topic.id || g.mode !== c.mode,
      );
      profile.goals.push({
        topicId: topic.id,
        mode: c.mode,
        objective: c.objective,
        status: c.status,
        ...provenance,
      });
    } else if (c.kind === "source") {
      profile.sourcePreferences = profile.sourcePreferences.filter(
        (p) =>
          p.sourceKind !== c.sourceKind || norm(p.source) !== norm(c.source),
      );
      profile.sourcePreferences.push({
        source: c.source,
        sourceKind: c.sourceKind,
        value: c.value,
        ...provenance,
      });
    } else if (c.kind === "depth")
      profile.contentPreferences.depth = { value: c.value, ...provenance };
    else if (c.kind === "formats")
      profile.contentPreferences.formats = {
        value: [...new Set(c.value)],
        ...provenance,
      };
    else if (c.kind === "styles")
      profile.contentPreferences.styles = {
        value: [...new Set(c.value)],
        ...provenance,
      };
  }
  profile.preferences.sort((a, b) => a.topicId.localeCompare(b.topicId));
  return profile;
}
