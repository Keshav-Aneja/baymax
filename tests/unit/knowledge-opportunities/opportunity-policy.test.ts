import test from "node:test";
import assert from "node:assert/strict";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import {
  canAllocate,
  canTransitionOpportunity,
  mergeDiscovery,
  expired,
  feedbackPriority,
} from "@baymax/knowledge-opportunity-engine/policies/opportunities";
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
  topics: [],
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
    focusPriorities: [],
    learningBudgetMinutes: 10,
    exploration: [],
    explorationBudget: { percent: 20, editionSize: 5, evidenceIds: [] },
  },
});
const original = KnowledgeOpportunity.parse({
  id: "a",
  userId: "u",
  profileVersion: 3,
  title: "Learn",
  topicIds: [],
  candidateDocumentIds: ["doc"],
  candidates: [
    {
      documentId: "doc",
      documentVersion: 1,
      sourceIds: ["source"],
      score: 0.8,
      methods: ["direct-reference"],
    },
  ],
  origin: "learning_plan",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "Goal",
  evidenceIds: [],
  priority: 0.5,
  estimatedMinutes: 6,
});
test("bank preserves qualified evidence, terminal records and edition budget", () => {
  const used = KnowledgeOpportunity.parse({
    ...original,
    id: "b",
    status: "selected",
    selectionDate: "2027-01-01",
  });
  assert.equal(canAllocate(context, [used], original, at), false);
  assert.equal(canAllocate(context, [], original, at), true);
  assert.equal(
    canAllocate(
      context,
      [],
      { ...original, origin: "exploration", estimatedMinutes: 3 },
      at,
    ),
    false,
  );
  assert.equal(canTransitionOpportunity("consumed", "selected"), false);
  assert.equal(canTransitionOpportunity("discovered", "selected"), false);
  assert.deepEqual(
    mergeDiscovery(
      original,
      {
        ...original,
        status: "discovered",
        candidates: [],
        candidateDocumentIds: [],
      },
      at,
    ),
    original,
  );
  assert.equal(expired({ ...original, expiresAt: at }, at), true);
});

test("source feedback changes only the learner's bounded discovery priority", () => {
  const feedback = {
    userId: "u",
    opportunityId: "past",
    rating: "useful" as const,
    recordedAt: at,
    sourceIds: ["source"],
  };
  assert.ok(feedbackPriority(original, [feedback]) > original.priority);
  assert.ok(
    feedbackPriority(original, [{ ...feedback, rating: "not-useful" }]) <
      original.priority,
  );
  assert.equal(
    feedbackPriority(original, [{ ...feedback, sourceIds: ["other"] }]),
    original.priority,
  );
});
