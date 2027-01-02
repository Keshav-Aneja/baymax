import { createHash } from "node:crypto";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  CandidateDocument,
  Document,
  KnowledgeOpportunity,
  LearningIntent,
  ExplorationHypothesis,
  OpportunityStatus,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import { includesPhrase } from "../../shared/eligibility.policy.ts";
export const opportunityId = (userId: string, key: unknown) =>
  "opportunity-" +
  createHash("sha256")
    .update(JSON.stringify([userId, key]))
    .digest("hex")
    .slice(0, 32);
export function matchesTopic(
  context: LearnerContext,
  topicIds: readonly string[],
  document: Document,
): boolean {
  const text =
    document.content.title + " " + (document.content.description ?? "");
  return context.topics
    .filter((t) => topicIds.includes(t.id))
    .some((t) =>
      [t.label, ...t.aliases].some((term) => includesPhrase(text, term)),
    );
}
export function allowedTopics(
  context: LearnerContext,
  ids: readonly string[],
): boolean {
  return ids.every(
    (id) =>
      context.topics.some((t) => t.id === id) && !blockedTopic(context, id),
  );
}
function base(
  context: LearnerContext,
  title: string,
  topicIds: string[],
  candidates: CandidateDocument[],
  at: string,
) {
  return {
    userId: context.profile.userId,
    profileVersion: context.profile.version,
    title,
    topicIds,
    candidates,
    candidateDocumentIds: candidates.map((c) => c.documentId),
    status: candidates.length
      ? ("qualified" as const)
      : ("discovered" as const),
    discoveredAt: at,
    updatedAt: at,
  };
}
function explainDiscovery(reason: string, candidates: CandidateDocument[]) {
  const providers = [
    ...new Set(
      candidates.flatMap((c) =>
        (c.discoveryOrigins ?? []).map((o) => o.provider),
      ),
    ),
  ].sort();
  return providers.length
    ? reason +
        "; original resources identified through " +
        providers.join(", ") +
        " (discovery leads, not independent evidence)"
    : reason;
}
export function fromIntent(
  context: LearnerContext,
  intent: LearningIntent,
  candidates: CandidateDocument[],
  at: string,
  index: number,
): KnowledgeOpportunity {
  return {
    ...base(context, intent.objective, intent.topicIds, candidates, at),
    id: opportunityId(context.profile.userId, [
      "learning",
      intent.mode,
      intent.objective,
      intent.topicIds,
    ]),
    origin: "learning_plan",
    learningIntentId: intent.id,
    estimatedMinutes: intent.estimatedMinutes,
    discoveryReason: explainDiscovery(intent.reason, candidates),
    evidenceIds: intent.evidenceIds,
    priority: Math.min(
      1,
      0.45 + 0.35 * (candidates[0]?.score ?? 0) + 0.2 / (index + 1),
    ),
  };
}
export function fromHypothesis(
  context: LearnerContext,
  hypothesis: ExplorationHypothesis,
  candidates: CandidateDocument[],
  at: string,
): KnowledgeOpportunity {
  const topicIds = [
    ...new Set(
      [hypothesis.anchorTopicId, hypothesis.targetTopicId].filter(
        (id): id is string => id !== undefined,
      ),
    ),
  ];
  return {
    ...base(context, hypothesis.targetLabel, topicIds, candidates, at),
    id: opportunityId(context.profile.userId, [
      "exploration",
      hypothesis.fingerprint,
    ]),
    origin: "exploration",
    hypothesisId: hypothesis.id,
    estimatedMinutes: hypothesis.estimatedMinutes,
    discoveryReason: explainDiscovery(hypothesis.reason, candidates),
    evidenceIds: hypothesis.profileEvidenceIds,
    priority: 0.25 + 0.35 * (candidates[0]?.score ?? 0),
    ...(hypothesis.kind === "emerging"
      ? { expiresAt: new Date(Date.parse(at) + 7 * 86400_000).toISOString() }
      : {}),
  };
}
export function expired(item: KnowledgeOpportunity, at: string): boolean {
  return (
    item.expiresAt !== undefined &&
    Date.parse(item.expiresAt) <= Date.parse(at) &&
    item.status !== "consumed"
  );
}
export function mergeDiscovery(
  old: KnowledgeOpportunity | undefined,
  next: KnowledgeOpportunity,
  at: string,
): KnowledgeOpportunity {
  if (!old) return next;
  if (
    old.status === "consumed" ||
    old.status === "selected" ||
    old.status === "expired"
  )
    return old;
  if (expired(old, at)) return { ...old, status: "expired", updatedAt: at };
  if (!next.candidates.length && old.candidates.length) return old;
  return {
    ...next,
    discoveredAt: old.discoveredAt,
    status:
      old.status === "deferred" && next.status === "qualified"
        ? "deferred"
        : next.status,
    ...(old.expiresAt ? { expiresAt: old.expiresAt } : {}),
  };
}
const transitions: Record<OpportunityStatus, readonly OpportunityStatus[]> = {
  discovered: ["deferred", "expired"],
  qualified: ["selected", "deferred", "expired"],
  deferred: ["selected", "expired"],
  selected: ["consumed", "deferred", "expired"],
  expired: [],
  consumed: [],
};
export function canTransitionOpportunity(
  from: OpportunityStatus,
  to: OpportunityStatus,
): boolean {
  return from === to || transitions[from].includes(to);
}
export function canAllocate(
  context: LearnerContext,
  bank: readonly KnowledgeOpportunity[],
  item: KnowledgeOpportunity,
  at: string,
  requested?: number,
): boolean {
  const budget = Math.min(
    requested ?? 180,
    context.effective.learningBudgetMinutes ?? requested ?? 15,
  );
  const used = bank.filter(
    (o) =>
      o.id !== item.id &&
      o.selectionDate === at.slice(0, 10) &&
      (o.status === "selected" || o.status === "consumed"),
  );
  if (
    used.reduce((sum, o) => sum + o.estimatedMinutes, 0) +
      item.estimatedMinutes >
    budget
  )
    return false;
  const { percent, editionSize } = context.effective.explorationBudget;
  if (used.length + 1 > editionSize) return false;
  if (item.origin !== "exploration") return true;
  const exploration = used.filter((o) => o.origin === "exploration");
  return (
    exploration.length + 1 <= Math.floor((editionSize * percent) / 100) &&
    exploration.reduce((sum, o) => sum + o.estimatedMinutes, 0) +
      item.estimatedMinutes <=
      Math.floor((budget * percent) / 100)
  );
}

export function feedbackPriority(
  item: KnowledgeOpportunity,
  feedback: readonly OpportunityFeedback[],
): number {
  const sourceIds = new Set(
    item.candidates.flatMap((candidate) => candidate.sourceIds),
  );
  const relevant = feedback.filter((entry) =>
    entry.sourceIds.some((id) => sourceIds.has(id)),
  );
  if (!relevant.length) return item.priority;
  const signal =
    relevant.reduce(
      (sum, entry) => sum + (entry.rating === "useful" ? 1 : -1),
      0,
    ) /
    (relevant.length + 2);
  return Math.max(0, Math.min(1, item.priority + 0.1 * signal));
}
