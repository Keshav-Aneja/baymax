import type {
  CanonicalSynthesis,
  EvidenceBundle,
  GapReport,
  QuestionResult,
  ResearchBrief,
  ResearchGap,
  ResearchRun,
  RetrievedDocument,
} from "@baymax/contracts/research-curation";
import type { ResearchInput } from "../ranking/ranking.policy.ts";
import {
  hasTopicalAnchor,
  relevanceTarget,
} from "../../shared/relevance.policy.ts";
import { sourceCoverageGap } from "../evidence/coverage-gap.policy.ts";
import { evidenceId, normalizeAssertion } from "../evidence/passages.policy.ts";

export function gapPriority(importance: number, gain: number, cost: number) {
  return cost > 0 ? (importance * gain) / cost : 0;
}
type GapSeed = Omit<
  ResearchGap,
  | "id"
  | "userId"
  | "runId"
  | "priority"
  | "status"
  | "documentLimit"
  | "updatedAt"
>;
export function identifyGaps(
  run: ResearchRun,
  brief: ResearchBrief,
  results: QuestionResult[],
  bundle: EvidenceBundle,
  synthesis: CanonicalSynthesis,
  input: ResearchInput,
  at: string,
  preserveBlockers = false,
): ResearchGap[] {
  const seeds: GapSeed[] = [];
  const target = relevanceTarget(run, brief, input.context.topics);
  const supported = bundle.claims.filter(
    (claim) =>
      claim.kind === "factual" &&
      !sourceCoverageGap(claim.statement) &&
      hasTopicalAnchor(claim.statement, target) &&
      bundle.assessments.some(
        (a) => a.claimId === claim.id && a.status === "supported",
      ),
  );
  const supportedIds = new Set(supported.map((claim) => claim.id));
  for (const question of brief.plan.questions) {
    const result = results.find((item) => item.questionId === question.id);
    const retrievedIds = new Set(
      result?.documents.map((item) => item.document.id),
    );
    const attributable = bundle.references.some(
      (ref) =>
        ref.relationship === "supports" &&
        supportedIds.has(ref.claimId) &&
        retrievedIds.has(ref.documentId),
    );
    if (result?.status === "retrieved" && attributable) continue;
    const mechanism = question.id === "mechanism";
    seeds.push({
      type: mechanism
        ? "mechanism"
        : question.id === "tradeoffs"
          ? "applicability"
          : "evidence",
      question: question.question,
      query: question.query,
      questionId: question.id,
      claimIds: [],
      importance: mechanism ? 1 : 0.8,
      estimatedInformationGain: 0.8,
      estimatedCost: 1,
      blocking: mechanism && !supported.length,
      retrievable: true,
    });
  }
  // Explicit source-coverage omissions are evidence of a gap, not teaching atoms.
  for (const claim of bundle.claims.filter((c) =>
    sourceCoverageGap(c.statement),
  )) {
    if (
      !bundle.assessments.some(
        (a) => a.claimId === claim.id && a.status === "supported",
      )
    )
      continue;
    seeds.push({
      type: "evidence",
      question: "Missing source information: " + claim.statement.slice(0, 900),
      query: claim.statement.slice(0, 300),
      claimIds: [claim.id],
      importance: 0.95,
      estimatedInformationGain: 0.75,
      estimatedCost: 1,
      blocking: false,
      // Current metadata retrieval cannot establish the absent information merely by finding more text.
      retrievable: false,
    });
  }
  for (const id of synthesis.unresolvedClaimIds) {
    const claim = bundle.claims.find((item) => item.id === id);
    if (!claim) continue;
    const assessment = bundle.assessments.find((item) => item.claimId === id);
    const disputed =
      assessment?.status === "disputed" ||
      assessment?.status === "contradicted";
    if (claim.kind !== "factual") continue;
    seeds.push({
      type: disputed ? "contradiction" : "evidence",
      question:
        (disputed
          ? "Under which conditions do sources disagree: "
          : "What supports: ") + claim.statement.slice(0, 850),
      query: claim.statement.slice(0, 300),
      claimIds: [id],
      importance: disputed ? 0.9 : 0.8,
      estimatedInformationGain: 0.7,
      estimatedCost: 1,
      blocking: bundle.atoms.length === 0,
      retrievable: true,
    });
  }
  const missing = new Set(
    input.prerequisites
      .filter(
        (edge) =>
          run.opportunity.topicIds.includes(edge.targetConceptId) &&
          !input.context.effective.knowledge.some(
            (state) =>
              state.conceptId === edge.prerequisiteConceptId &&
              state.level === "mastered",
          ),
      )
      .map((edge) => edge.prerequisiteConceptId),
  );
  for (const id of missing) {
    const label =
      input.context.topics.find((topic) => topic.id === id)?.label ?? id;
    seeds.push({
      type: "prerequisite",
      question: "Learner readiness: understand " + label,
      query: label.slice(0, 300),
      claimIds: [],
      importance: 0.9,
      estimatedInformationGain: 0.4,
      estimatedCost: 1,
      blocking: true,
      retrievable: false,
    });
  }
  if (bundle.passages.length)
    seeds.push({
      type: "applicability",
      question:
        "What empirical conditions and limitations are established beyond source-provided metadata?",
      query: run.opportunity.title.slice(0, 300),
      claimIds: [],
      importance: 0.5,
      estimatedInformationGain: 0.2,
      estimatedCost: 1,
      blocking: false,
      retrievable: false,
    });
  if (
    run.depth === "deep" &&
    new Set(bundle.passages.map((p) => p.independenceGroupId)).size < 3
  )
    seeds.push({
      type: "perspective",
      question:
        "Which additional authorized perspectives address this subject?",
      query: run.opportunity.title.slice(0, 300),
      claimIds: [],
      importance: 0.6,
      estimatedInformationGain: 0.5,
      estimatedCost: 2,
      blocking: false,
      retrievable: true,
    });
  const oldDocs = results
    .flatMap((result) => result.documents)
    .filter(
      (item) =>
        item.document.content.type === "documentation" &&
        (item.document.content.updatedAt ||
          item.document.content.publishedAt) &&
        Date.parse(at) -
          Date.parse(
            item.document.content.updatedAt ??
              item.document.content.publishedAt ??
              at,
          ) >
          365 * 86400000,
    );
  if (oldDocs.length)
    seeds.push({
      type: "freshness",
      question:
        "Is more recent documentation available for this version-sensitive topic?",
      query: (run.opportunity.title + " current documentation").slice(0, 300),
      claimIds: [],
      importance: 0.7,
      estimatedInformationGain: 0.7,
      estimatedCost: 1,
      blocking: false,
      retrievable: true,
    });
  if (preserveBlockers && seeds.filter((s) => s.blocking).length > 40)
    throw new Error("Blocking gap capacity exceeded");
  return seeds
    .map((seed, index): ResearchGap => ({
      ...seed,
      id: evidenceId("gap", [run.id, index, seed.type, seed.question]),
      userId: run.userId,
      runId: run.id,
      priority: gapPriority(
        seed.importance,
        seed.estimatedInformationGain,
        seed.estimatedCost,
      ),
      status: "open",
      documentLimit: 0,
      updatedAt: at,
    }))
    .sort(
      (a, b) =>
        (preserveBlockers ? Number(b.blocking) - Number(a.blocking) : 0) ||
        b.priority - a.priority ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 40);
}
export function resolveGap(
  gap: ResearchGap,
  primary: EvidenceBundle,
  followup: EvidenceBundle,
  at: string,
  retrievedDocs: RetrievedDocument[] = [],
): ResearchGap {
  const exact = gap.claimIds.every((id) => {
    const claim = primary.claims.find((item) => item.id === id);
    const next = followup.claims.find(
      (item) =>
        claim &&
        normalizeAssertion(item.statement) ===
          normalizeAssertion(claim.statement),
    );
    return (
      next &&
      followup.assessments.some(
        (item) => item.claimId === next.id && item.status === "supported",
      )
    );
  });
  const fresh =
    gap.type !== "freshness" ||
    retrievedDocs.some((item) => {
      const published =
        item.document.content.updatedAt ?? item.document.content.publishedAt;
      return (
        published !== undefined &&
        Date.parse(at) - Date.parse(published) <= 365 * 86400000
      );
    });
  const resolved =
    fresh &&
    gap.type !== "contradiction" &&
    gap.retrievable &&
    followup.atoms.length > 0 &&
    (gap.claimIds.length === 0 || exact);
  return {
    ...gap,
    status: resolved ? "resolved" : "unresolvable",
    followup,
    updatedAt: at,
    resolution: resolved
      ? "Additional exact source attribution retrieved; empirical verification remains qualified"
      : gap.type === "contradiction"
        ? "Conflicting source claims remain; metadata cannot establish the conditions needed to resolve the disagreement"
        : "No new sufficient authorized source-attribution evidence was found",
  };
}
export function makeGapReport(
  run: ResearchRun,
  gaps: ResearchGap[],
  primary: EvidenceBundle,
  stopReason: GapReport["stopReason"],
  at: string,
): GapReport {
  const unresolved = gaps.filter((gap) => gap.status !== "resolved");
  const atoms =
    primary.atoms.length +
    gaps
      .filter((gap) => gap.status === "resolved")
      .reduce((sum, gap) => sum + (gap.followup?.atoms.length ?? 0), 0);
  return {
    userId: run.userId,
    runId: run.id,
    version: 1,
    gaps,
    quality:
      !atoms || unresolved.some((gap) => gap.blocking)
        ? "blocked"
        : "qualified",
    unresolvedGapIds: unresolved.map((gap) => gap.id),
    stopReason,
    updatedAt: at,
  };
}
