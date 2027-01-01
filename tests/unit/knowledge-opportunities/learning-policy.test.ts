import test from "node:test";
import assert from "node:assert/strict";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { planLearning } from "@baymax/knowledge-opportunity-engine/policies/learning";
import { validatePrerequisite } from "@baymax/knowledge-opportunity-engine/policies/learning-graph";
const at = "2027-01-01T00:00:00.000Z";
const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "u",
    version: 4,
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
      id: "storage",
      kind: "concept",
      label: "Storage pages",
      parentId: "database",
    },
    {
      id: "compaction",
      kind: "concept",
      label: "Compaction",
      parentId: "database",
    },
  ],
  evidenceIds: ["goal"],
  effective: {
    interests: [],
    exclusions: [],
    goals: [
      {
        topicId: "compaction",
        mode: "mastery",
        objective: "Understand compaction",
        status: "active",
        evidenceIds: ["goal"],
        updatedAt: at,
      },
    ],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [],
    context: [],
    focusPriorities: [],
    learningBudgetMinutes: 10,
    exploration: [],
    explorationBudget: { percent: 10, editionSize: 10, evidenceIds: [] },
  },
});
test("learning plan honors verified prerequisite order, budget, version and exclusions", () => {
  const edge = {
    userId: "u",
    targetConceptId: "compaction",
    prerequisiteConceptId: "storage",
    confirmedAt: at,
  };
  assert.equal(validatePrerequisite(context, [], edge), true);
  assert.equal(
    validatePrerequisite(context, [edge], {
      targetConceptId: "storage",
      prerequisiteConceptId: "compaction",
    }),
    false,
  );
  const plan = planLearning(
    context,
    { maxMinutes: 15, maxIntents: 5 },
    [edge],
    at,
  );
  assert.deepEqual(
    plan.intents.map((i) => i.targetConceptIds[0]),
    ["storage", "compaction"],
  );
  assert.equal(
    plan.intents.reduce((sum, i) => sum + i.estimatedMinutes, 0),
    10,
  );
  assert.equal(plan.profileVersion, 4);
  assert.equal(
    planLearning(
      context,
      { maxMinutes: 15, maxIntents: 5 },
      [edge],
      "2027-01-02T00:00:00Z",
    ).id,
    plan.id,
  );
  const blocked = planLearning(
    {
      ...context,
      effective: { ...context.effective, exclusions: ["storage"] },
    },
    { maxIntents: 5 },
    [edge],
    at,
  );
  assert.equal(blocked.intents.length, 0);
  assert.equal(blocked.deferred[0]?.reason, "blocked-prerequisite");
  const limited = planLearning(
    context,
    { maxMinutes: 3, maxIntents: 5 },
    [edge],
    at,
  );
  assert.equal(limited.intents.length, 1);
  assert.equal(limited.deferred[0]?.reason, "budget");
});
