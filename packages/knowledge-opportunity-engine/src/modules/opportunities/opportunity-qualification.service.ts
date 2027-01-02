import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  CandidateDocument,
  Document,
  DiscoveryMatch,
  DocumentEvidence,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  CandidateDecision,
  DecisionObserver,
} from "../../ports/decision-observer.ts";
import type { KnowledgeRepository } from "../../ports/repository.ts";
import { classifyEvidence } from "../discovery/evidence-eligibility.policy.ts";
import { documentAllowed } from "../../shared/eligibility.policy.ts";
import { allowedTopics, matchesTopic, expired } from "./opportunity.policy.ts";
export async function currentDocument(
  store: KnowledgeRepository,
  userId: string,
  id: string,
): Promise<Document | undefined> {
  return (await store.documentVersions(userId, id)).at(-1);
}
export async function directCandidate(
  store: KnowledgeRepository,
  context: LearnerContext,
  reference: DocumentEvidence,
  evidenceOnly = false,
): Promise<CandidateDocument | undefined> {
  const doc = await currentDocument(
    store,
    context.profile.userId,
    reference.documentId,
  );
  if (
    !doc ||
    doc.version !== reference.documentVersion ||
    !documentAllowed(
      context,
      doc,
      await store.sourceNames(context.profile.userId, doc.id),
    )
  )
    return undefined;
  const sourceIds = await store.provenance(context.profile.userId, doc.id);
  return sourceIds.length &&
    (!evidenceOnly ||
      classifyEvidence(doc, sourceIds, true).kind === "candidate")
    ? {
        documentId: doc.id,
        documentVersion: doc.version,
        sourceIds,
        score: 0.5,
        methods: ["direct-reference"],
      }
    : undefined;
}
export async function qualifyMatches(
  store: KnowledgeRepository,
  context: LearnerContext,
  hits: readonly DiscoveryMatch[],
  topicIds: readonly string[],
  limit: number,
  observe?: DecisionObserver,
  evidenceOnly = false,
): Promise<CandidateDocument[]> {
  const selected: CandidateDocument[] = [];
  const overlapping = new Set<string>();
  const decisions: CandidateDecision[] = [];
  const record = (
    hit: DiscoveryMatch,
    index: number,
    reason: CandidateDecision["reason"],
    outputRank: number | null,
  ) => {
    if (observe)
      decisions.push({
        documentId: hit.document.id,
        version: hit.document.version,
        inputRank: index + 1,
        outputRank,
        reason,
        discoveryOnly: hit.document.content.discoveryOnly === true,
        hasDescription: Boolean(hit.document.content.description),
        score: hit.score,
      });
  };
  for (const [index, hit] of hits.entries()) {
    const reason =
      (evidenceOnly || Boolean(hit.discoveryOrigins?.length)) &&
      classifyEvidence(hit.document, hit.sourceIds, true).kind !== "candidate"
        ? "evidence-ineligible"
        : hit.score < 0.22
          ? "below-threshold"
          : overlapping.has(hit.document.id)
            ? "overlap"
            : !hit.sourceIds.length
              ? "missing-provenance"
              : !matchesTopic(context, topicIds, hit.document)
                ? "topic-mismatch"
                : !documentAllowed(
                      context,
                      hit.document,
                      await store.sourceNames(
                        context.profile.userId,
                        hit.document.id,
                      ),
                    )
                  ? "scope-excluded"
                  : "selected";
    if (reason !== "selected") {
      record(hit, index, reason, null);
      continue;
    }
    selected.push({
      documentId: hit.document.id,
      documentVersion: hit.document.version,
      sourceIds: hit.sourceIds,
      ...(hit.discoveryOrigins?.length
        ? { discoveryOrigins: hit.discoveryOrigins }
        : {}),
      score: hit.score,
      methods: hit.methods,
    });
    record(hit, index, "selected", selected.length);
    for (const id of hit.overlappingDocumentIds) overlapping.add(id);
    if (selected.length >= limit) {
      if (observe)
        for (const [tailIndex, tail] of hits.slice(index + 1).entries())
          record(tail, index + tailIndex + 1, "not-examined-capacity", null);
      break;
    }
  }
  observe?.({ stage: "opportunity-qualification", limit, entries: decisions });
  return selected;
}

export async function isEligible(
  store: KnowledgeRepository,
  context: LearnerContext,
  item: KnowledgeOpportunity,
  at: string,
  evidenceOnly = false,
): Promise<boolean> {
  if (
    expired(item, at) ||
    !allowedTopics(context, item.topicIds) ||
    !item.candidates.length
  )
    return false;
  if (item.hypothesisId) {
    const hypothesis = await store.findHypothesis(
      context.profile.userId,
      item.hypothesisId,
    );
    if (
      !hypothesis ||
      hypothesis.status === "dismissed" ||
      hypothesis.status === "skipped"
    )
      return false;
  }
  // Preserve the exact checked version; revised or newly excluded evidence requires requalification.
  for (const ref of item.candidates)
    if (!(await directCandidate(store, context, ref, evidenceOnly)))
      return false;
  return true;
}
