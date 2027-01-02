import type {
  CandidateDocument,
  Document,
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { answerability } from "../discovery/answerability.policy.ts";
import { stableDocumentCompare } from "../discovery/discovery.policy.ts";

export type TargetedCandidate = CandidateDocument & { document: Document };
export function candidateReference(
  candidate: TargetedCandidate,
): CandidateDocument {
  return {
    documentId: candidate.documentId,
    documentVersion: candidate.documentVersion,
    sourceIds: candidate.sourceIds,
    ...(candidate.discoveryOrigins?.length
      ? { discoveryOrigins: candidate.discoveryOrigins }
      : {}),
    score: candidate.score,
    methods: candidate.methods,
  };
}
export function potentialCovered(
  pool: readonly TargetedCandidate[],
  group: SearchGroup,
  plan: ObjectivePlan,
  context: LearnerContext,
) {
  const covered = new Set(
    pool.flatMap(
      (c) =>
        answerability(c.document, c.score, group, plan, context)
          .plausibleCriterionIds,
    ),
  );
  return group.criterionIds.every((id) => covered.has(id));
}

/** Preserve baseline candidates when they cover other criteria. Replace
 * redundant versions only when a newly admitted candidate adds potential. */
export function selectTargetedCandidates(
  pool: readonly TargetedCandidate[],
  groups: readonly SearchGroup[],
  plan: ObjectivePlan,
  context: LearnerContext,
  limit: number,
): CandidateDocument[] {
  const remaining = [
    ...new Map(
      pool.map((c) => [c.documentId + ":" + c.documentVersion, c]),
    ).values(),
  ].map((c) => ({
    candidate: c,
    signals: groups.map((g) =>
      answerability(c.document, c.score, g, plan, context),
    ),
  }));
  const selected: CandidateDocument[] = [];
  const open = new Set(groups.flatMap((g) => g.criterionIds));
  while (remaining.length && selected.length < limit) {
    const score = (c: (typeof remaining)[number]) => {
      const newIds = new Set(
        c.signals
          .flatMap((s) => s.plausibleCriterionIds)
          .filter((id) => open.has(id)),
      );
      return (
        0.65 * Math.max(0, ...c.signals.map((s) => s.potential)) +
        (0.25 * newIds.size) / Math.max(1, open.size) +
        0.1 * c.candidate.score
      );
    };
    remaining.sort(
      (a, b) =>
        score(b) - score(a) ||
        stableDocumentCompare(a.candidate.document, b.candidate.document),
    );
    const next = remaining.shift();
    if (!next) break;
    for (const id of next.signals.flatMap((s) => s.plausibleCriterionIds))
      open.delete(id);
    selected.push(candidateReference(next.candidate));
  }
  return selected;
}
