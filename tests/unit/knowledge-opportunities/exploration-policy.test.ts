import test from "node:test";
import assert from "node:assert/strict";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { Document } from "@baymax/contracts/knowledge-opportunities";
import { proposeExploration } from "@baymax/knowledge-opportunity-engine/policies/exploration";
const at = "2027-01-01T00:00:00.000Z";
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
    { id: "database", kind: "topic", label: "Databases" },
    {
      id: "replication",
      kind: "concept",
      label: "Replication",
      parentId: "database",
    },
    {
      id: "consensus",
      kind: "concept",
      label: "Consensus",
      parentId: "database",
    },
    { id: "nature", kind: "topic", label: "Nature" },
  ],
  evidenceIds: ["evidence"],
  effective: {
    interests: [
      {
        topicId: "replication",
        value: "interested",
        origin: "explicit",
        confidence: 1,
        evidenceIds: ["evidence"],
        updatedAt: at,
      },
    ],
    exclusions: [],
    goals: [],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [],
    context: [],
    focusPriorities: [],
    learningBudgetMinutes: 30,
    exploration: [
      {
        topicId: "consensus",
        label: "Consensus",
        anchorTopicId: "replication",
        relationship: "sibling",
        reason: "Shared parent",
        score: 1,
        evidenceIds: ["evidence"],
      },
      {
        topicId: "nature",
        label: "Nature",
        anchorTopicId: "replication",
        relationship: "related",
        reason: "Explicit link to investigate",
        score: 0.9,
        evidenceIds: ["evidence"],
      },
    ],
    explorationBudget: { percent: 40, editionSize: 10, evidenceIds: [] },
  },
});
function doc(id: string, title: string): Document {
  return Document.parse({
    id,
    scope: "public",
    sourceId: "source",
    contentHash: "a".repeat(64),
    discoveredAt: at,
    version: 1,
    content: {
      canonicalUrl: "https://example.org/" + id,
      title,
      type: "article",
      access: "public",
      publishedAt: at,
    },
  });
}
test("four hypothesis classes are provisional, budgeted, and not repeated", () => {
  const docs = [
    doc("new", "Replication research"),
    doc("different", "History of typography"),
  ];
  const items = proposeExploration(
    context,
    { maxHypotheses: 10 },
    docs,
    [],
    at,
  );
  assert.deepEqual(
    new Set(items.map((h) => h.kind)),
    new Set(["adjacent", "cross-domain", "emerging", "serendipity"]),
  );
  assert.equal(
    items.reduce((sum, h) => sum + h.estimatedMinutes, 0),
    12,
  );
  assert.ok(items.every((h) => h.verification === "unverified"));
  assert.equal(
    proposeExploration(context, { maxHypotheses: 10 }, docs, items, at).length,
    0,
  );
  assert.equal(
    proposeExploration(
      {
        ...context,
        effective: {
          ...context.effective,
          explorationBudget: { percent: 0, editionSize: 10, evidenceIds: [] },
        },
      },
      { maxHypotheses: 10 },
      docs,
      [],
      at,
    ).length,
    0,
  );
  const blocked = proposeExploration(
    { ...context, effective: { ...context.effective, exclusions: ["nature"] } },
    { maxHypotheses: 10 },
    docs,
    [],
    at,
  );
  assert.ok(!blocked.some((h) => h.targetTopicId === "nature"));
});
