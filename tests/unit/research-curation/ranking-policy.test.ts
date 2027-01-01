import assert from "node:assert/strict";
import test from "node:test";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import { RankRequest } from "@baymax/contracts/research-curation";
import type { ResearchInput } from "@baymax/research-curation-engine/inputs";
import { rankCandidates } from "@baymax/research-curation-engine/policies/ranking";
import {
  canTransition,
  isTerminal,
} from "@baymax/research-curation-engine/policies/runs";

const at = "2027-01-01T00:00:00Z";
const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "u",
    version: 3,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  },
  topics: [
    { id: "fundamentals", label: "Fundamentals", kind: "concept", aliases: [] },
    { id: "blocked", label: "Blocked", kind: "topic", aliases: [] },
    {
      id: "child",
      label: "Child",
      kind: "concept",
      aliases: [],
      parentId: "blocked",
    },
  ],
  evidenceIds: [],
  effective: {
    interests: [],
    exclusions: ["blocked"],
    goals: [],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [
      { conceptId: "fundamentals", reason: "unassessed", evidenceIds: [] },
    ],
    context: [],
    focusPriorities: ["fundamentals"],
    learningBudgetMinutes: 10,
    exploration: [],
    explorationBudget: { percent: 20, editionSize: 5, evidenceIds: [] },
  },
});
const original = KnowledgeOpportunity.parse({
  id: "strong",
  userId: "u",
  profileVersion: 3,
  title: "Fundamentals",
  topicIds: ["fundamentals"],
  candidateDocumentIds: ["doc"],
  candidates: [
    {
      documentId: "doc",
      documentVersion: 1,
      sourceIds: ["source"],
      score: 0.9,
      methods: ["direct-reference"],
    },
  ],
  origin: "learning_plan",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "Goal",
  evidenceIds: [],
  priority: 0.9,
  estimatedMinutes: 6,
});
const options: ResearchInput = {
  context,
  opportunities: [
    original,
    {
      ...original,
      id: "weak",
      topicIds: [],
      priority: 0.3,
      candidates: [{ ...original.candidates[0]!, score: 0.2 }],
    },
    { ...original, id: "excluded", topicIds: ["child"] },
    { ...original, id: "foreign", userId: "other" },
    { ...original, id: "empty", candidates: [] },
  ],
  eligibleIds: ["strong", "weak", "excluded", "foreign", "empty"],
  prerequisites: [],
  evaluations: [],
};
test("ranking prioritizes the labeled high-value opportunity and never overrides exclusions or scope", () => {
  const request = RankRequest.parse({
    maxRuns: 1,
    budget: {
      maxDocuments: 3,
      maxIterations: 1,
      maxTokens: 0,
      maxCostMicros: 0,
    },
  });
  const result = rankCandidates(options, request, new Set(), at);
  assert.deepEqual(result, rankCandidates(options, request, new Set(), at));
  const selected = result.decisions.filter((d) => d.decision === "research");
  assert.equal(selected.length, 1);
  assert.equal(selected[0]?.opportunityId, "strong");
  // Labeled synthetic Precision@1 is 1, not a real-world quality claim.
  assert.equal(selected[0]?.researchDepth, "light");
  assert.deepEqual(result.allocatedBudget, request.budget);
  for (const id of ["excluded", "foreign", "empty"])
    assert.equal(
      result.decisions.find((d) => d.opportunityId === id)?.decision,
      "reject",
    );
  assert.equal(
    result.decisions.find((d) => d.opportunityId === "weak")?.decision,
    "defer",
  );
});
test("ranking weights are configurable, active runs are suppressed, and tiny budgets are honored", () => {
  const request = RankRequest.parse({
    mode: "awareness",
    weights: {
      relevance: 1,
      novelty: 0,
      learningValue: 0,
      evidenceQuality: 0,
      transferability: 0,
      practicalValue: 0,
      timeliness: 0,
    },
    maxRuns: 4,
    budget: {
      maxDocuments: 1,
      maxIterations: 1,
      maxTokens: 0,
      maxCostMicros: 0,
    },
  });
  const result = rankCandidates(options, request, new Set(["strong"]), at);
  assert.equal(
    result.decisions.find((d) => d.opportunityId === "strong")?.overallScore,
    1,
  );
  assert.equal(
    result.decisions.find((d) => d.opportunityId === "strong")?.decision,
    "defer",
  );
  assert.equal(result.allocatedBudget.maxDocuments, 1);
  assert.equal(result.allocatedBudget.maxCostMicros, 0);
  assert.equal(
    rankCandidates(options, { ...request, maxRuns: 0 }, new Set(), at)
      .allocatedBudget.maxDocuments,
    0,
  );
  assert.equal(canTransition("pending", "planning"), true);
  assert.equal(canTransition("pending", "completed"), false);
  assert.equal(canTransition("completed", "retrieving"), false);
  assert.equal(isTerminal("cancelled"), true);
});

test("preliminary source quality uses only matching versioned observations and objective modes alter ranking components", () => {
  const sampled = {
    sourceId: "source",
    topic: "Fundamentals",
    evaluatedAt: at,
    sampleSize: 3,
    relevantDocuments: 3,
    citedDocuments: 3,
    primaryTypeDocuments: 3,
    successfulRuns: 2,
    failedRuns: 0,
    confidence: "sampled" as const,
    unverified: ["accuracy" as const],
    evidence: [{ documentId: "doc", documentVersion: 1 }],
  };
  const mastery = RankRequest.parse({ mode: "mastery" });
  const before = rankCandidates(options, mastery, new Set(), at).decisions.find(
    (d) => d.opportunityId === "strong",
  );
  const after = rankCandidates(
    { ...options, evaluations: [sampled] },
    mastery,
    new Set(),
    at,
  ).decisions.find((d) => d.opportunityId === "strong");
  assert.ok(before && after);
  assert.ok(
    after.componentScores.evidenceQuality >
      before.componentScores.evidenceQuality,
  );
  assert.ok(after.reasons.includes("observed-source-sample"));
  const unrelated = rankCandidates(
    {
      ...options,
      evaluations: [
        { ...sampled, evidence: [{ documentId: "doc", documentVersion: 2 }] },
      ],
    },
    mastery,
    new Set(),
    at,
  ).decisions.find((d) => d.opportunityId === "strong");
  assert.equal(
    unrelated?.componentScores.evidenceQuality,
    before.componentScores.evidenceQuality,
  );
  const awareness = rankCandidates(
    options,
    RankRequest.parse({ mode: "awareness" }),
    new Set(),
    at,
  ).decisions.find((d) => d.opportunityId === "strong");
  assert.notEqual(awareness?.overallScore, before.overallScore);
});
