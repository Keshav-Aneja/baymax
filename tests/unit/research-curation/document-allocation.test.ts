import assert from "node:assert/strict";
import test from "node:test";
import {
  DocumentInput,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import {
  ResearchRun,
  ResearchBrief,
} from "@baymax/contracts/research-curation";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import {
  allocateQuestionDocuments,
  initialQuestionAllocation,
} from "@baymax/research-curation-engine/policies/document-allocation";
const at = "2027-01-01T00:00:00.000Z";
const source = defineSource(
  "u",
  { kind: "manual", name: "Fixture", access: "private" },
  at,
);
const doc = (id: string) => ({
  document: normalizeDocument(
    "u",
    source,
    DocumentInput.parse({
      canonicalUrl: "https://fixture.invalid/" + id,
      title: id,
      description: "A usable synthetic explanation.",
      type: "article",
    }),
    at,
  ),
  sourceIds: [source.id],
  score: 1,
});
test("round robin admits unique versions, shares only actual matching alternatives, and keeps prior charges", () => {
  const [a, b, c, d, e, f] = ["a", "b", "c", "d", "e", "f"].map(doc);
  assert.ok(a && b && c && d && e && f);
  const result = allocateQuestionDocuments(
    [
      { questionId: "q1", limit: 2, documents: [a, b, c, d] },
      { questionId: "q2", limit: 2, documents: [a, b, e, f] },
    ],
    [],
  );
  assert.deepEqual(result.documents.get("q1"), [a, c]);
  assert.deepEqual(result.documents.get("q2"), [b, e]);
  assert.equal(result.newly.length, 4);
  const shared = allocateQuestionDocuments(
    [
      { questionId: "q1", limit: 2, documents: [a] },
      { questionId: "q2", limit: 2, documents: [a] },
    ],
    [],
  );
  assert.equal(shared.newly.length, 1);
  assert.deepEqual(shared.documents.get("q2"), [a]);
  const resumed = allocateQuestionDocuments(
    [{ questionId: "q3", limit: 2, documents: [a, b] }],
    shared.newly,
  );
  assert.deepEqual(resumed.documents.get("q3"), [b, a]);
  assert.equal(resumed.newly.length, 1);
});
test("deep, standard and light fix the initial ceiling before retrieval", () => {
  const opportunity = KnowledgeOpportunity.parse({
    id: "op",
    userId: "u",
    profileVersion: 0,
    title: "Fixture",
    topicIds: ["t"],
    candidates: [],
    candidateDocumentIds: [],
    origin: "user_import",
    status: "qualified",
    discoveredAt: at,
    updatedAt: at,
    discoveryReason: "Synthetic",
    evidenceIds: [],
    priority: 1,
    estimatedMinutes: 6,
  });
  const plan = {
    questions: [
      { id: "a", question: "A?", query: "a", dependsOn: [] },
      { id: "b", question: "B?", query: "b", dependsOn: [] },
      { id: "c", question: "C?", query: "c", dependsOn: ["a", "b"] },
    ],
    completionCriteria: ["Preserve evidence"],
  };
  for (const [depth, maxDocuments, maxIterations, expected] of [
    ["deep", 12, 5, [3, 3, 3]],
    ["standard", 6, 3, [2, 2]],
    ["light", 3, 1, [3]],
  ] as const) {
    const budget = {
      maxDocuments,
      maxIterations,
      maxTokens: 0,
      maxCostMicros: 0,
    };
    const run = ResearchRun.parse({
      id: "run",
      userId: "u",
      rankingBatchId: "batch",
      profileVersion: 0,
      opportunity,
      status: "pending",
      depth,
      budget,
      usage: {
        maxDocuments: 0,
        maxIterations: 0,
        maxTokens: 0,
        maxCostMicros: 0,
      },
      createdAt: at,
      updatedAt: at,
    });
    const brief = ResearchBrief.parse({
      userId: "u",
      runId: "run",
      opportunityId: "op",
      profileVersion: 0,
      objective: "Fixture",
      knownConceptIds: [],
      targetConceptIds: [],
      preferredSourceTypes: [],
      depth,
      budget,
      plan,
      planner: "deterministic",
      createdAt: at,
    });
    assert.deepEqual(
      [...initialQuestionAllocation(run, brief).values()],
      expected,
    );
  }
});
