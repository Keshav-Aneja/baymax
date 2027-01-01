import {
  learningFeatures,
  learningPolicyVersion,
  type LearningTreatment,
} from "@baymax/contracts/learning-engine/treatment";
import type {
  ComponentScores,
  RankRequest,
  RankingDecision,
  ResearchBudget,
  ResearchDepth,
  RankingWeights,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  KnowledgeOpportunity,
  ObjectivePlan,
  SearchGroup,
  Prerequisite,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
export interface ResearchInput {
  context: LearnerContext;
  opportunities: KnowledgeOpportunity[];
  eligibleIds: readonly string[];
  prerequisites: Prerequisite[];
  evaluations: SourceEvaluation[];
  objectivePlans?: ObjectivePlan[];
  searchGroups?: SearchGroup[];
}

export const rankingPolicyVersion = "pre-rank-v1";
const weights: Record<RankRequest["mode"], RankingWeights> = {
  mastery: {
    relevance: 0.2,
    novelty: 0.15,
    learningValue: 0.25,
    evidenceQuality: 0.15,
    transferability: 0.15,
    practicalValue: 0.08,
    timeliness: 0.02,
  },
  awareness: {
    relevance: 0.2,
    novelty: 0.15,
    learningValue: 0.1,
    evidenceQuality: 0.15,
    transferability: 0.05,
    practicalValue: 0.1,
    timeliness: 0.25,
  },
  exploration: {
    relevance: 0.1,
    novelty: 0.25,
    learningValue: 0.1,
    evidenceQuality: 0.15,
    transferability: 0.25,
    practicalValue: 0.05,
    timeliness: 0.1,
  },
  practical: {
    relevance: 0.2,
    novelty: 0.1,
    learningValue: 0.15,
    evidenceQuality: 0.15,
    transferability: 0.1,
    practicalValue: 0.25,
    timeliness: 0.05,
  },
  revision: {
    relevance: 0.25,
    novelty: 0.15,
    learningValue: 0.3,
    evidenceQuality: 0.15,
    transferability: 0.1,
    practicalValue: 0.04,
    timeliness: 0.01,
  },
};
export const emptyBudget: ResearchBudget = {
  maxDocuments: 0,
  maxIterations: 0,
  maxTokens: 0,
  maxCostMicros: 0,
};
const depthLimits: Record<
  ResearchDepth,
  { documents: number; iterations: number; tokens: number; cost: number }
> = {
  light: { documents: 3, iterations: 1, tokens: 1000, cost: 1000 },
  standard: { documents: 6, iterations: 3, tokens: 4000, cost: 4000 },
  deep: { documents: 12, iterations: 5, tokens: 10000, cost: 10000 },
};
const depths: ResearchDepth[] = ["deep", "standard", "light"];
function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}
function mean(values: number[], fallback: number) {
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : fallback;
}

function isBlocked(
  input: ResearchInput,
  opportunity: KnowledgeOpportunity,
  at: string,
) {
  const { context } = input;
  if (opportunity.userId !== context.profile.userId) return "scope-mismatch";
  if (
    !input.eligibleIds.includes(opportunity.id) ||
    !["qualified", "deferred"].includes(opportunity.status)
  )
    return "not-currently-qualified";
  if (
    opportunity.expiresAt &&
    Date.parse(opportunity.expiresAt) <= Date.parse(at)
  )
    return "expired";
  if (!opportunity.candidates.length) return "no-candidate-evidence";
  const registry = new Map(context.topics.map((topic) => [topic.id, topic]));
  for (const id of opportunity.topicIds) {
    if (!registry.has(id)) return "unknown-topic";
    const seen = new Set<string>();
    let current: string | undefined = id;
    while (current && !seen.has(current)) {
      if (context.effective.exclusions.includes(current))
        return "explicit-exclusion";
      seen.add(current);
      current = registry.get(current)?.parentId;
    }
  }
  return undefined;
}

function sourceSample(
  input: ResearchInput,
  opportunity: KnowledgeOpportunity,
): number | undefined {
  const observations = new Map<string, SourceEvaluation>();
  for (const evaluation of input.evaluations) {
    if (
      evaluation.sampleSize === 0 ||
      evaluation.confidence === "insufficient" ||
      !opportunity.candidates.some(
        (candidate) =>
          candidate.sourceIds.includes(evaluation.sourceId) &&
          evaluation.evidence.some(
            (ref) =>
              ref.documentId === candidate.documentId &&
              ref.documentVersion === candidate.documentVersion,
          ),
      )
    )
      continue;
    const older = observations.get(evaluation.sourceId);
    if (!older || evaluation.evaluatedAt > older.evaluatedAt)
      observations.set(evaluation.sourceId, evaluation);
  }
  if (!observations.size) return undefined;
  return mean(
    [...observations.values()].map((sample) =>
      clamp(
        (sample.citedDocuments + sample.primaryTypeDocuments) /
          (2 * sample.sampleSize),
      ),
    ),
    0.5,
  );
}
export function componentScores(
  input: ResearchInput,
  opportunity: KnowledgeOpportunity,
  mode: RankRequest["mode"],
  at: string,
): ComponentScores {
  const { context, prerequisites } = input;
  const ids = new Set(opportunity.topicIds);
  const goals = context.effective.goals.filter((goal) => ids.has(goal.topicId));
  const interests = context.effective.interests.filter((interest) =>
    ids.has(interest.topicId),
  );
  const gaps = context.effective.knowledgeGaps.filter((gap) =>
    ids.has(gap.conceptId),
  );
  const knowledge = context.effective.knowledge.filter((state) =>
    ids.has(state.conceptId),
  );
  const focus = context.effective.focusPriorities.some((id) => ids.has(id));
  const unlocks = new Set(
    prerequisites
      .filter((edge) => ids.has(edge.prerequisiteConceptId))
      .map((edge) => edge.targetConceptId),
  ).size;
  const novelty = mean(
    [...ids].map((id) => {
      const state = knowledge.find((item) => item.conceptId === id);
      if (!state) return 0.5;
      const estimate = mode === "revision" ? state.score : 1 - state.score;
      return state.confidence * estimate + (1 - state.confidence) * 0.5;
    }),
    0.5,
  );
  const ageDays = Math.max(
    0,
    (Date.parse(at) - Date.parse(opportunity.discoveredAt)) / 86400000,
  );
  return {
    relevance: clamp(
      Math.max(
        opportunity.priority,
        goals.length ? 0.9 : 0,
        focus ? 1 : 0,
        interests.length ? 0.7 : 0,
      ),
    ),
    novelty,
    learningValue: clamp(
      0.3 +
        (gaps.length ? 0.35 : 0) +
        (goals.length ? 0.25 : 0) +
        Math.min(0.1, unlocks * 0.05),
    ),
    // Metadata signal only; this is not verified claim support or source credibility.
    evidenceQuality: clamp(
      0.65 *
        mean(
          opportunity.candidates.map((candidate) => candidate.score),
          0,
        ) +
        0.35 * (sourceSample(input, opportunity) ?? 0.5),
    ),
    transferability: clamp(
      0.25 + Math.min(0.55, unlocks * 0.15) + (ids.size > 1 ? 0.2 : 0),
    ),
    practicalValue: goals.some((goal) => goal.mode === "practical")
      ? 0.9
      : mode === "practical" && goals.length
        ? 0.65
        : 0.35,
    timeliness: 1 / (1 + ageDays / 7),
  };
}
function aggregate(scores: ComponentScores, policy: RankingWeights) {
  const keys: readonly (keyof ComponentScores)[] = [
    "relevance",
    "novelty",
    "learningValue",
    "evidenceQuality",
    "transferability",
    "practicalValue",
    "timeliness",
  ];
  const denominator = keys.reduce((sum, key) => sum + policy[key], 0);
  return denominator > 0
    ? clamp(
        keys.reduce((sum, key) => sum + scores[key] * policy[key], 0) /
          denominator,
      )
    : 0;
}
export function aggregateRankingScores(
  scores: ComponentScores,
  request: RankRequest,
) {
  return aggregate(scores, request.weights ?? weights[request.mode]);
}
function compare(a: RankingDecision, b: RankingDecision) {
  return (
    b.overallScore - a.overallScore ||
    a.opportunityId.localeCompare(b.opportunityId)
  );
}
function reserve(
  depth: ResearchDepth,
  remaining: ResearchBudget,
): ResearchBudget | undefined {
  const limits = depthLimits[depth];
  if (
    remaining.maxDocuments < (depth === "light" ? 1 : limits.documents) ||
    remaining.maxIterations < limits.iterations
  )
    return undefined;
  // Zero token/cost budgets preserve a deterministic local-only research plan.
  return {
    maxDocuments: Math.min(remaining.maxDocuments, limits.documents),
    maxIterations: limits.iterations,
    maxTokens: Math.min(remaining.maxTokens, limits.tokens),
    maxCostMicros: Math.min(remaining.maxCostMicros, limits.cost),
  };
}
export function addBudget(
  a: ResearchBudget,
  b: ResearchBudget,
): ResearchBudget {
  return {
    maxDocuments: a.maxDocuments + b.maxDocuments,
    maxIterations: a.maxIterations + b.maxIterations,
    maxTokens: a.maxTokens + b.maxTokens,
    maxCostMicros: a.maxCostMicros + b.maxCostMicros,
  };
}
function remainingBudget(
  total: ResearchBudget,
  used: ResearchBudget,
): ResearchBudget {
  return {
    maxDocuments: total.maxDocuments - used.maxDocuments,
    maxIterations: total.maxIterations - used.maxIterations,
    maxTokens: total.maxTokens - used.maxTokens,
    maxCostMicros: total.maxCostMicros - used.maxCostMicros,
  };
}
export function rankCandidates(
  input: ResearchInput,
  request: RankRequest,
  activeIds: ReadonlySet<string>,
  at: string,
  treatment: LearningTreatment = "legacy",
) {
  const policy = request.weights ?? weights[request.mode];
  const preliminary = input.opportunities
    .map((opportunity): RankingDecision => {
      const scores = componentScores(input, opportunity, request.mode, at);
      const blocked = isBlocked(input, opportunity, at);
      const score = aggregate(scores, policy);
      const depth: ResearchDepth =
        request.mode === "mastery" && scores.learningValue >= 0.75
          ? "deep"
          : score >= 0.55
            ? "standard"
            : "light";
      return {
        opportunityId: opportunity.id,
        profileVersion: input.context.profile.version,
        policyVersion: learningPolicyVersion(treatment),
        stage: "pre_research",
        componentScores: scores,
        overallScore: score,
        reasons: blocked
          ? [blocked]
          : [
              "metadata-evidence-only",
              ...(sourceSample(input, opportunity) === undefined
                ? ["source-quality-unknown"]
                : ["observed-source-sample"]),
              ...(scores.relevance >= 0.8 ? ["goal-or-focus-alignment"] : []),
              ...(scores.learningValue >= 0.65
                ? ["learning-gap-or-prerequisite-leverage"]
                : []),
              ...(scores.novelty >= 0.5 ? ["potential-new-learning"] : []),
            ],
        decision: blocked ? "reject" : "defer",
        researchDepth: depth,
      };
    })
    .sort((a, b) => {
      if (!learningFeatures(treatment).stableSelection) return compare(a, b);
      const key = (id: string) => {
        const item = input.opportunities.find(
          (opportunity) => opportunity.id === id,
        );
        return item
          ? JSON.stringify([
              item.title.normalize("NFKC").trim().toLowerCase(),
              [...item.topicIds].sort(),
              item.origin,
            ])
          : "";
      };
      const x = key(a.opportunityId),
        y = key(b.opportunityId);
      return b.overallScore - a.overallScore || (x < y ? -1 : x > y ? 1 : 0);
    });
  // Preserve one eligible requested learning goal before speculative exploration.
  // The remaining slots follow normal ranking and the caller's mode/budget.
  const requestedGoal =
    learningFeatures(treatment).targeted &&
    (request.mode === "mastery" || request.mode === "practical")
      ? preliminary.find((d) => {
          if (
            d.decision === "reject" ||
            d.overallScore < 0.25 ||
            activeIds.has(d.opportunityId)
          )
            return false;
          const o = input.opportunities.find((o) => o.id === d.opportunityId);
          const plan = input.objectivePlans?.find(
            (p) =>
              p.intentId === o?.learningIntentId &&
              p.profileVersion === input.context.profile.version,
          );
          return (
            o?.origin === "learning_plan" &&
            plan?.clauses.some((c) => c.source === "goal")
          );
        })
      : undefined;
  const ordered = requestedGoal
    ? [
        {
          ...requestedGoal,
          reasons: [...requestedGoal.reasons, "explicit-goal-first-slot"],
        },
        ...preliminary.filter((d) => d !== requestedGoal),
      ]
    : preliminary;
  let allocated = { ...emptyBudget },
    count = 0;
  const decisions = ordered.map((decision): RankingDecision => {
    if (decision.decision === "reject") return decision;
    if (activeIds.has(decision.opportunityId))
      return {
        ...decision,
        reasons: [...decision.reasons, "active-research-run"],
      };
    if (decision.overallScore < 0.25)
      return {
        ...decision,
        reasons: [...decision.reasons, "below-research-threshold"],
      };
    if (count >= request.maxRuns)
      return {
        ...decision,
        reasons: [...decision.reasons, "run-budget-exhausted"],
      };
    for (const depth of depths.slice(depths.indexOf(decision.researchDepth))) {
      const allocation = reserve(
        depth,
        remainingBudget(request.budget, allocated),
      );
      if (!allocation) continue;
      allocated = addBudget(allocated, allocation);
      count++;
      return {
        ...decision,
        decision: "research",
        researchDepth: depth,
        reservedBudget: allocation,
        reasons: [...decision.reasons, "budget-allocated"],
      };
    }
    return {
      ...decision,
      reasons: [...decision.reasons, "document-or-iteration-budget-exhausted"],
    };
  });
  return { decisions, allocatedBudget: allocated };
}
