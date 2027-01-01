import { Effect } from "effect";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import type { RetrievedDocument } from "@baymax/contracts/research-curation";
import { Discovery } from "@baymax/knowledge-opportunity-engine/services";
import { classifyEvidence } from "@baymax/knowledge-opportunity-engine/policies/evidence-eligibility";
import { stableDocumentCompare } from "@baymax/knowledge-opportunity-engine/policies/discovery";
import type {
  CandidateDecision,
  DecisionObserver,
} from "@baymax/knowledge-opportunity-engine/decision-observer";

const key = (doc: RetrievedDocument) =>
  doc.document.id + ":" + doc.document.version;
const compareId = (a: RetrievedDocument, b: RetrievedDocument) =>
  a.document.id.localeCompare(b.document.id);

/** Bounded metadata scan; no extraction or investigation budget is charged here. */
export function evidencePool(
  discovery: ContextValue,
  userId: string,
  context: LearnerContext,
  opportunity: KnowledgeOpportunity,
  query: string,
  limit: number,
  excluded: readonly string[],
  memory: readonly RetrievedDocument[],
  stable: boolean,
  returnPool: boolean,
  observe?: DecisionObserver,
) {
  return Effect.gen(function* () {
    const maxPool = Math.min(100, 5 * limit + excluded.length);
    const hits = yield* discovery.searchEvidence(
      userId,
      context,
      { query, limit: maxPool },
      stable,
    );
    const proposals = new Map<
      string,
      { item: RetrievedDocument; origin: "memory" | "search" | "seed" }
    >();
    const decisions: CandidateDecision[] = [];
    const admit = (
      item: RetrievedDocument,
      origin: "memory" | "search" | "seed",
    ) => {
      if (
        excluded.includes(item.document.id) ||
        classifyEvidence(item.document, item.sourceIds, true).kind !==
          "candidate"
      ) {
        if (observe)
          decisions.push({
            documentId: item.document.id,
            version: item.document.version,
            inputRank: null,
            outputRank: null,
            discoveryOnly: item.document.content.discoveryOnly === true,
            hasDescription: Boolean(item.document.content.description),
            score: item.score,
            origin,
            reason: excluded.includes(item.document.id)
              ? "previously-retrieved"
              : "evidence-ineligible",
          });
        return;
      }
      const previous = proposals.get(key(item));
      if (!previous || previous.item.score < item.score) {
        const retainedMemory =
          item.reusedMemoryId ?? previous?.item.reusedMemoryId;
        proposals.set(key(item), {
          item: {
            ...item,
            ...(retainedMemory ? { reusedMemoryId: retainedMemory } : {}),
          },
          origin,
        });
      }
    };
    for (const item of memory.slice(0, 1)) admit(item, "memory");
    for (const hit of hits)
      admit(
        { document: hit.document, sourceIds: hit.sourceIds, score: hit.score },
        "search",
      );
    for (const ref of opportunity.candidates) {
      if (excluded.includes(ref.documentId)) continue;
      const current = yield* discovery.knownDocument(
        userId,
        context,
        ref.documentId,
        ref.documentVersion,
      );
      if (current) admit({ ...current, score: ref.score }, "seed");
    }
    const ranked = [...proposals.values()].sort(
      (a, b) =>
        b.item.score - a.item.score ||
        (stable
          ? stableDocumentCompare(a.item.document, b.item.document)
          : compareId(a.item, b.item)),
    );
    const cap = returnPool ? maxPool : limit;
    if (observe) {
      for (const [i, { item, origin }] of ranked.entries())
        decisions.push({
          documentId: item.document.id,
          version: item.document.version,
          inputRank: i + 1,
          outputRank: i < cap ? i + 1 : null,
          discoveryOnly: item.document.content.discoveryOnly === true,
          hasDescription: Boolean(item.document.content.description),
          score: item.score,
          origin,
          reason: i < cap ? "selected" : "rank-cutoff",
        });
      observe({
        stage: returnPool ? "research-pool" : "research-retrieval",
        limit: cap,
        entries: decisions,
      });
    }
    return ranked.slice(0, cap).map(({ item }) => item);
  });
}

type ContextValue = typeof Discovery.Service;
