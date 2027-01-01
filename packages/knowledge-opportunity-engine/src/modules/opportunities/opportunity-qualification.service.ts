import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  CandidateDocument,
  Document,
  DiscoveryMatch,
  DocumentEvidence,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import type { KnowledgeRepository } from "../../ports/repository.ts";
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
  return sourceIds.length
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
): Promise<CandidateDocument[]> {
  const selected: CandidateDocument[] = [];
  const overlapping = new Set<string>();
  for (const hit of hits) {
    if (
      hit.score < 0.22 ||
      overlapping.has(hit.document.id) ||
      !hit.sourceIds.length ||
      !matchesTopic(context, topicIds, hit.document) ||
      !documentAllowed(
        context,
        hit.document,
        await store.sourceNames(context.profile.userId, hit.document.id),
      )
    )
      continue;
    selected.push({
      documentId: hit.document.id,
      documentVersion: hit.document.version,
      sourceIds: hit.sourceIds,
      score: hit.score,
      methods: hit.methods,
    });
    for (const id of hit.overlappingDocumentIds) overlapping.add(id);
    if (selected.length >= limit) break;
  }
  return selected;
}
export async function isEligible(
  store: KnowledgeRepository,
  context: LearnerContext,
  item: KnowledgeOpportunity,
  at: string,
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
    if (!(await directCandidate(store, context, ref))) return false;
  return true;
}
