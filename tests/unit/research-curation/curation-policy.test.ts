import { critiquePackage } from "../../../packages/research-curation-engine/src/modules/orchestration/critic.policy.ts";
import { memoryEntries } from "../../../packages/research-curation-engine/src/modules/memory/memory.policy.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  KnowledgeOpportunity,
  DocumentInput,
} from "@baymax/contracts/knowledge-opportunities";
import {
  ResearchRun,
  ResearchBrief,
  RankingDecision,
  KnowledgePackage,
} from "@baymax/contracts/research-curation";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import { synthesize } from "@baymax/research-curation-engine/policies/synthesis";
import { RankRequest } from "@baymax/contracts/research-curation";
import { curateKnowledge } from "../../../packages/research-curation-engine/src/modules/curation/curation.policy.ts";

const at = "2027-01-01T00:00:00Z";
const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "u",
    version: 1,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  },
  topics: [{ id: "cache", label: "Cache", kind: "concept", aliases: [] }],
  evidenceIds: [],
  effective: {
    interests: [],
    exclusions: [],
    goals: [],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [],
    context: [],
    focusPriorities: ["cache"],
    learningBudgetMinutes: 5,
    exploration: [],
    explorationBudget: { percent: 10, editionSize: 3, evidenceIds: [] },
  },
});
const opportunity = KnowledgeOpportunity.parse({
  id: "op",
  userId: "u",
  profileVersion: 1,
  title: "Caching",
  topicIds: ["cache"],
  candidateDocumentIds: [],
  candidates: [],
  origin: "user_import",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "Fixture",
  evidenceIds: [],
  priority: 0.8,
  estimatedMinutes: 10,
});
const budget = {
  maxDocuments: 6,
  maxIterations: 3,
  maxTokens: 0,
  maxCostMicros: 0,
};
const run = ResearchRun.parse({
  id: "run",
  userId: "u",
  rankingBatchId: "batch",
  profileVersion: 1,
  opportunity,
  status: "curating",
  depth: "standard",
  budget,
  usage: budget,
  createdAt: at,
  updatedAt: at,
});
const ranking = RankingDecision.parse({
  opportunityId: "op",
  profileVersion: 1,
  policyVersion: "test",
  stage: "pre_research",
  componentScores: {
    relevance: 0.8,
    novelty: 0.8,
    learningValue: 0.8,
    evidenceQuality: 0.8,
    transferability: 0.8,
    practicalValue: 0.8,
    timeliness: 0.8,
  },
  overallScore: 0.8,
  reasons: ["fixture"],
  decision: "research",
  researchDepth: "standard",
});
const source = defineSource(
  "u",
  { kind: "manual", name: "Test", access: "private" },
  at,
);
const document = normalizeDocument(
  "u",
  source,
  DocumentInput.parse({
    title: "Cache",
    canonicalUrl: "https://example.org/cache",
    type: "research_paper",
    description:
      "Caching can reduce latency. Caching can introduce stale reads.",
  }),
  at,
);
const passages = extractPassages([
  { document, sourceIds: [source.id], score: 0.9 },
]);
const bundle = buildEvidence(
  run,
  passages,
  extractClaims(passages),
  "deterministic",
  [],
  at,
);
const synthesis = synthesize(
  run,
  bundle,
  context.topics,
  ranking,
  at,
  RankRequest.parse({}),
  undefined,
  false,
);
const brief = ResearchBrief.parse({
  userId: "u",
  runId: run.id,
  opportunityId: opportunity.id,
  profileVersion: 1,
  objective: "Understand caching",
  knownConceptIds: [],
  targetConceptIds: ["cache"],
  preferredSourceTypes: [],
  depth: "standard",
  budget,
  plan: {
    completionCriteria: ["Find attributable evidence"],
    questions: [
      {
        id: "core",
        question: "What is caching?",
        query: "caching",
        dependsOn: [],
      },
    ],
  },
  planner: "deterministic",
  createdAt: at,
});
const candidate = {
  run,
  brief,
  synthesis,
  report: {
    userId: "u",
    runId: run.id,
    version: 1,
    gaps: [],
    quality: "qualified" as const,
    unresolvedGapIds: [],
    stopReason: "complete" as const,
    updatedAt: at,
  },
  bundles: [bundle],
};
const input = {
  context,
  opportunities: [opportunity],
  eligibleIds: [opportunity.id],
  prerequisites: [],
  evaluations: [],
};
test("curation limits learning time and defers mastered material except in revision", () => {
  const value = KnowledgePackage.parse(
    curateKnowledge(
      "pkg",
      [candidate],
      input,
      { runIds: [run.id], maxMinutes: 30, mode: "mastery" },
      at,
    ),
  );
  assert.equal(value.maxMinutes, 5);
  assert.equal(value.sequence.length, 1);
  assert.equal(value.quality, "qualified");
  const mastered = LearnerContext.parse({
    ...context,
    effective: {
      ...context.effective,
      knowledge: [
        {
          conceptId: "cache",
          level: "mastered",
          score: 1,
          confidence: 1,
          distinctQuestions: 10,
          attempts: 10,
          recall: { attempts: 2, correct: 2 },
          misconceptions: [],
          evidenceIds: [],
          updatedAt: at,
          nextReviewAt: "2027-02-01T00:00:00Z",
        },
      ],
    },
  });
  const advanced = { ...input, context: mastered };
  assert.equal(
    curateKnowledge(
      "pkg",
      [candidate],
      advanced,
      { runIds: [run.id], maxMinutes: 30, mode: "mastery" },
      at,
    ).quality,
    "blocked",
  );
  assert.equal(
    curateKnowledge(
      "pkg",
      [candidate],
      advanced,
      { runIds: [run.id], maxMinutes: 30, mode: "revision" },
      at,
    ).quality,
    "qualified",
  );
});

test("public research memory contains neutral evidence only; private records remain learner scoped", () => {
  const value = KnowledgePackage.parse(
    curateKnowledge(
      "pkg",
      [candidate],
      input,
      { runIds: [run.id], maxMinutes: 30, mode: "mastery" },
      at,
    ),
  );
  const privateEntries = memoryEntries(value, at);
  assert.ok(privateEntries.length);
  assert.ok(privateEntries.every((entry) => entry.scope === "user:u"));
  const publicValue = KnowledgePackage.parse({
    ...value,
    sequence: value.sequence.map((item) => ({
      ...item,
      passages: item.passages.map((p) => ({ ...p, scope: "public" })),
    })),
  });
  const entries = memoryEntries(publicValue, at);
  assert.ok(entries.length);
  assert.ok(entries.every((entry) => entry.scope === "public"));
  assert.ok(
    entries.every(
      (entry) =>
        !Object.hasOwn(entry, "userId") &&
        !Object.hasOwn(entry, "packageId") &&
        !Object.hasOwn(entry.passage, "sourceIds"),
    ),
  );
  assert.notEqual(entries[0]?.id, privateEntries[0]?.id);
});

test("critic rejects fabricated claim provenance and over-budget packages", () => {
  const value = KnowledgePackage.parse(
    curateKnowledge(
      "pkg",
      [candidate],
      input,
      { runIds: [run.id], maxMinutes: 30, mode: "mastery" },
      at,
    ),
  );
  assert.deepEqual(critiquePackage(value, [bundle], at), []);
  const overBudget = { ...value, maxMinutes: 1 };
  assert.ok(
    critiquePackage(overBudget, [bundle], at).includes(
      "Learning time exceeds budget",
    ),
  );
  const fabricated = {
    ...value,
    sequence: value.sequence.map((item) => ({
      ...item,
      claims: item.claims.map((claim) => ({
        ...claim,
        statement: "Fabricated statement unsupported by source.",
      })),
    })),
  };
  assert.ok(
    critiquePackage(fabricated, [bundle], at).includes(
      "Claim is unsupported or disputed",
    ),
  );
});

test("curation independently checks claim-level topic relevance even when a document has the correct title", () => {
  const mixedDoc = normalizeDocument(
    "u",
    source,
    DocumentInput.parse({
      title: "Cache",
      canonicalUrl: "https://example.org/mixed",
      type: "research_paper",
      description:
        "Caching can reduce latency. Tomatoes grow with sunlight. Cache measurements are not provided in the available source.",
    }),
    at,
  );
  const all = extractPassages([
    { document: mixedDoc, sourceIds: [source.id], score: 0.9 },
  ]);
  const evidence = buildEvidence(
    run,
    all,
    extractClaims(all),
    "deterministic",
    [],
    at,
  );
  const value = curateKnowledge(
    "pkg",
    [{ ...candidate, bundles: [evidence] }],
    input,
    { runIds: [run.id], maxMinutes: 30, mode: "mastery" },
    at,
  );
  assert.equal(value.sequence.length, 1);
  assert.ok(value.sequence[0]?.claims[0]?.statement.includes("reduce latency"));
  assert.ok(
    value.decisions.some((d) => d.reason.includes("No direct lexical anchor")),
  );
});
