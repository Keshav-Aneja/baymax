import { createHash } from "node:crypto";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  Document,
  ExplorationHypothesis,
  ExplorationRequest,
} from "@baymax/contracts/knowledge-opportunities";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import { includesPhrase } from "../../shared/eligibility.policy.ts";
type Proposal = Pick<
  ExplorationHypothesis,
  | "kind"
  | "relationship"
  | "anchorTopicId"
  | "targetTopicId"
  | "targetLabel"
  | "reason"
  | "profileEvidenceIds"
  | "documents"
>;
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const evidence = (doc: Document) => ({
  documentId: doc.id,
  documentVersion: doc.version,
});
function root(context: LearnerContext, id: string): string {
  const seen = new Set<string>();
  let current = id;
  while (!seen.has(current)) {
    seen.add(current);
    const parent = context.topics.find(
      (topic) => topic.id === current,
    )?.parentId;
    if (!parent) break;
    current = parent;
  }
  return current;
}
function topicProposals(
  context: LearnerContext,
  documents: readonly Document[],
): Proposal[] {
  return context.effective.exploration
    .filter(
      (c) =>
        !blockedTopic(context, c.topicId) &&
        !blockedTopic(context, c.anchorTopicId),
    )
    .map((c) => {
      const cross = root(context, c.topicId) !== root(context, c.anchorTopicId);
      return {
        kind: cross ? "cross-domain" : "adjacent",
        relationship: cross ? "shares_underlying_principle" : "extends",
        anchorTopicId: c.anchorTopicId,
        targetTopicId: c.topicId,
        targetLabel: c.label,
        reason: c.reason + "; connection is a hypothesis requiring research.",
        profileEvidenceIds: c.evidenceIds,
        documents: documents
          .filter((d) =>
            includesPhrase(
              d.content.title + " " + (d.content.description ?? ""),
              c.label,
            ),
          )
          .slice(0, 3)
          .map(evidence),
      };
    });
}
function corpusProposals(
  context: LearnerContext,
  documents: readonly Document[],
  at: string,
): Proposal[] {
  const ids = [
    ...new Set([
      ...context.effective.focusPriorities,
      ...context.effective.goals.map((g) => g.topicId),
      ...context.effective.interests.map((i) => i.topicId),
    ]),
  ].filter((id) => !blockedTopic(context, id));
  const anchors = context.topics.filter((t) => ids.includes(t.id));
  const matching = (doc: Document) =>
    anchors.find((t) =>
      [t.label, ...t.aliases].some((term) =>
        includesPhrase(
          doc.content.title + " " + (doc.content.description ?? ""),
          term,
        ),
      ),
    );
  const result: Proposal[] = [];
  for (const doc of documents) {
    const anchor = matching(doc);
    const date = doc.content.publishedAt;
    if (
      anchor &&
      date &&
      Date.parse(date) <= Date.parse(at) &&
      Date.parse(at) - Date.parse(date) <= 30 * 86400_000
    ) {
      result.push({
        kind: "emerging",
        relationship: "extends",
        anchorTopicId: anchor.id,
        targetTopicId: anchor.id,
        targetLabel: doc.content.title,
        reason:
          "Recent publication on an active topic; novelty and technical significance still require verification.",
        profileEvidenceIds: context.effective.interests
          .filter((i) => i.topicId === anchor.id)
          .flatMap((i) => i.evidenceIds),
        documents: [evidence(doc)],
      });
    } else if (!anchor && doc.scope === "public" && anchors.length) {
      result.push({
        kind: "serendipity",
        relationship: "potential_connection",
        targetLabel: doc.content.title,
        reason:
          "A public corpus item outside current topic labels; investigate whether it offers a worthwhile unexpected learning opportunity.",
        profileEvidenceIds: [],
        documents: [evidence(doc)],
      });
    }
  }
  return result;
}
export function explorationAllocation(
  context: LearnerContext,
  request: ExplorationRequest,
) {
  const { percent, editionSize } = context.effective.explorationBudget;
  const total = Math.min(
    request.maxMinutes ?? 180,
    context.effective.learningBudgetMinutes ?? request.maxMinutes ?? 15,
  );
  return {
    slots: Math.min(
      request.maxHypotheses,
      Math.floor((editionSize * percent) / 100),
    ),
    minutes: Math.floor((total * percent) / 100),
  };
}
export function proposeExploration(
  context: LearnerContext,
  request: ExplorationRequest,
  documents: readonly Document[],
  history: readonly ExplorationHypothesis[],
  at: string,
): ExplorationHypothesis[] {
  const date = at.slice(0, 10),
    allocation = explorationAllocation(context, request);
  const used = history.filter((item) => item.editionDate === date);
  let slots = allocation.slots - used.length;
  let minutes =
    allocation.minutes - used.reduce((sum, h) => sum + h.estimatedMinutes, 0);
  if (slots <= 0 || minutes <= 0) return [];
  const proposals = [
    ...topicProposals(context, documents),
    ...corpusProposals(context, documents, at),
  ];
  const seen = new Set(
    history
      .filter(
        (h) =>
          h.status === "dismissed" ||
          Date.parse(at) - Date.parse(h.createdAt) < 7 * 86400_000,
      )
      .map((h) => h.fingerprint),
  );
  const result: ExplorationHypothesis[] = [];
  // Rotate the four classes to avoid selecting only the same kind of curiosity.
  const groups = new Map<Proposal["kind"], Proposal[]>();
  for (const proposal of proposals) {
    const group = groups.get(proposal.kind) ?? [];
    group.push(proposal);
    groups.set(proposal.kind, group);
  }
  while (
    slots > 0 &&
    minutes > 0 &&
    [...groups.values()].some((g) => g.length)
  ) {
    for (const group of groups.values()) {
      const proposal = group.shift();
      if (!proposal || slots <= 0 || minutes <= 0) continue;
      const fingerprint = digest([
        proposal.kind,
        proposal.anchorTopicId,
        proposal.targetTopicId,
        proposal.targetTopicId && proposal.kind !== "emerging"
          ? null
          : proposal.documents[0]?.documentId,
      ]);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      const estimatedMinutes = Math.min(3, minutes);
      result.push({
        ...proposal,
        id:
          "hypothesis-" +
          digest([context.profile.userId, date, fingerprint]).slice(0, 32),
        userId: context.profile.userId,
        profileVersion: context.profile.version,
        editionDate: date,
        estimatedMinutes,
        verification: "unverified",
        createdAt: at,
        status: "proposed",
        fingerprint,
      });
      slots--;
      minutes -= estimatedMinutes;
    }
  }
  return result;
}
