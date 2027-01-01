import type {
  ResearchBudget,
  ResearchCycleMetrics,
  ResearchRun,
  KnowledgePackage,
  EvidenceBundle,
  QuestionResult,
  ResearchCycle,
  RecordedResearchFeedback,
  ResearchEvaluation,
} from "@baymax/contracts/research-curation";
import { emptyBudget } from "../ranking/ranking.policy.ts";
export function sumBudget(items: ResearchBudget[]): ResearchBudget {
  return items.reduce(
    (sum, item) => ({
      maxDocuments: sum.maxDocuments + item.maxDocuments,
      maxIterations: sum.maxIterations + item.maxIterations,
      maxTokens: sum.maxTokens + item.maxTokens,
      maxCostMicros: sum.maxCostMicros + item.maxCostMicros,
    }),
    emptyBudget,
  );
}
export function withinBudget(value: ResearchBudget, limit: ResearchBudget) {
  return (
    value.maxDocuments <= limit.maxDocuments &&
    value.maxIterations <= limit.maxIterations &&
    value.maxTokens <= limit.maxTokens &&
    value.maxCostMicros <= limit.maxCostMicros
  );
}
export function cycleMetrics(
  runs: ResearchRun[],
  bundles: EvidenceBundle[],
  questions: QuestionResult[],
  packages: KnowledgePackage[],
  elapsedMs: number,
): ResearchCycleMetrics {
  const uniquePackages = [...new Map(packages.map((p) => [p.id, p])).values()];
  const claims = bundles.flatMap((bundle) => bundle.assessments);
  return {
    allocated: sumBudget(runs.map((r) => r.budget)),
    used: sumBudget(runs.map((r) => r.usage)),
    completedRuns: runs.filter((r) => r.status === "completed").length,
    blockedRuns: runs.filter((r) => r.status === "blocked").length,
    reusedDocuments: new Set(
      questions.flatMap((q) =>
        q.documents
          .filter((d) => d.reusedMemoryId)
          .map((d) => d.document.id + ":" + d.document.version),
      ),
    ).size,
    attributedClaims: claims.filter((a) => a.status === "supported").length,
    unresolvedClaims: claims.filter((a) => a.status !== "supported").length,
    selectedAtoms: uniquePackages.reduce(
      (sum, p) => sum + p.sequence.length,
      0,
    ),
    qualifiedPackages: uniquePackages.filter((p) => p.quality === "qualified")
      .length,
    elapsedMs: Math.max(0, elapsedMs),
  };
}
export function evaluateCycles(
  cycles: ResearchCycle[],
  feedback: RecordedResearchFeedback[],
): ResearchEvaluation {
  const attributed = cycles.reduce(
      (sum, c) => sum + c.metrics.attributedClaims,
      0,
    ),
    unresolved = cycles.reduce((sum, c) => sum + c.metrics.unresolvedClaims, 0);
  return {
    cycles: cycles.length,
    completed: cycles.filter((c) => c.status === "completed").length,
    packages: cycles.reduce((sum, c) => sum + c.metrics.qualifiedPackages, 0),
    attributionCoverage:
      attributed + unresolved ? attributed / (attributed + unresolved) : 0,
    feedbackCounts: {
      useful: feedback.filter((f) => f.kind === "useful").length,
      too_long: feedback.filter((f) => f.kind === "too_long").length,
      too_basic: feedback.filter((f) => f.kind === "too_basic").length,
      too_advanced: feedback.filter((f) => f.kind === "too_advanced").length,
      not_relevant: feedback.filter((f) => f.kind === "not_relevant").length,
      unclear_evidence: feedback.filter((f) => f.kind === "unclear_evidence")
        .length,
    },
    limitations: [
      "Operational indicators across the bounded cycle history, not factual accuracy or measured learning outcomes",
      "Token and monetary units denote local reservations, not verified provider bills",
    ],
  };
}
