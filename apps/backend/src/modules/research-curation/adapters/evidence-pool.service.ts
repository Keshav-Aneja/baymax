import type { AdvisorService } from "@baymax/research-curation-engine/research-advisor";
import { adviseRanking } from "./research-advisor-rank.service.ts";
import { Effect } from "effect";
import {
  answerability,
  rankForGroup,
} from "@baymax/knowledge-opportunity-engine/policies/answerability";
import type { GroupSearchContext } from "@baymax/research-curation-engine/retrieval";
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
  groupContext?: GroupSearchContext,
  scoreGroup = false,
  diverse = false,
  advisor?: AdvisorService,
  current?: (items: readonly RetrievedDocument[]) => Effect.Effect<boolean>,
) {
  return Effect.gen(function* () {
    const maxPool = Math.min(100, 5 * limit + excluded.length);
    const hits = yield* discovery.searchEvidence(
      userId,
      context,
      { query, limit: maxPool },
      stable,
    );
    const excludedKeys = new Set(
      groupContext?.priorVersions?.map(
        (v) => v.documentId + ":" + v.documentVersion,
      ) ?? [],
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
        excludedKeys.has(key(item)) ||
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
            reason:
              excluded.includes(item.document.id) || excludedKeys.has(key(item))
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
    const baseRanked = [...proposals.values()].sort(
      (a, b) =>
        b.item.score - a.item.score ||
        (stable
          ? stableDocumentCompare(a.item.document, b.item.document)
          : compareId(a.item, b.item)),
    );
    let computed =
      scoreGroup && groupContext
        ? rankForGroup(
            baseRanked.map((p) => p.item),
            groupContext.group,
            groupContext.plan,
            context,
            diverse,
            opportunity.topicIds,
          )
        : undefined;
    if (computed && groupContext && advisor && current)
      computed = yield* adviseRanking(
        advisor,
        context,
        opportunity,
        groupContext,
        computed,
        diverse,
        current,
      );
    const ranked = computed
      ? computed.flatMap((row) => {
          const proposal = proposals.get(key(row.item));
          return proposal ? [proposal] : [];
        })
      : baseRanked;
    const numericTrace = (item: RetrievedDocument) => {
      if (!scoreGroup || !groupContext) return {};
      const scored = answerability(
        item.document,
        item.score,
        groupContext.group,
        groupContext.plan,
        context,
        opportunity.topicIds,
      );
      return {
        answerability: {
          ...scored.features,
          potential: Math.min(1, scored.potential),
        },
      };
    };
    const cap = returnPool ? maxPool : limit;
    if (observe) {
      for (const [i, { item, origin }] of ranked.entries())
        decisions.push({
          documentId: item.document.id,
          version: item.document.version,
          inputRank: baseRanked.findIndex((p) => key(p.item) === key(item)) + 1,
          outputRank: i < cap ? i + 1 : null,
          discoveryOnly: item.document.content.discoveryOnly === true,
          hasDescription: Boolean(item.document.content.description),
          score: item.score,
          ...numericTrace(item),
          origin,
          reason: i < cap ? "selected" : "rank-cutoff",
        });
      if (computed) {
        const selectedKeys = new Set(ranked.map((p) => key(p.item)));
        for (const [index, p] of baseRanked.entries())
          if (!selectedKeys.has(key(p.item)))
            decisions.push({
              documentId: p.item.document.id,
              version: p.item.document.version,
              inputRank: index + 1,
              outputRank: null,
              discoveryOnly: p.item.document.content.discoveryOnly === true,
              hasDescription: Boolean(p.item.document.content.description),
              score: p.item.score,
              ...numericTrace(p.item),
              origin: p.origin,
              reason: "topic-mismatch",
            });
      }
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
