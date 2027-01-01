import assert from "node:assert/strict";
import test from "node:test";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import { planLearning } from "@baymax/knowledge-opportunity-engine/policies/learning";
import { buildObjectivePlan } from "@baymax/knowledge-opportunity-engine/policies/objective";
const at = "2027-01-01T00:00:00.000Z";
const goal = (objective: string, mode = "mastery") => ({
  topicId: "q",
  mode,
  objective,
  status: "active",
  evidenceIds: ["goal"],
  updatedAt: at,
});
const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "u",
    version: 2,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  },
  topics: [
    { id: "q", kind: "concept", label: "Quarks", aliases: ["quark"] },
    { id: "matter", kind: "concept", label: "Matter" },
  ],
  evidenceIds: ["goal"],
  effective: {
    interests: [],
    exclusions: [],
    goals: [
      goal("Define a quark and explain why isolated quarks are not observed"),
      goal("Compare quarks and leptons in terms of charge", "practical"),
    ],
    sources: [],
    content: {},
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [
      { conceptId: "q", reason: "recall-due", evidenceIds: ["goal"] },
    ],
    context: [],
    focusPriorities: ["q"],
    learningBudgetMinutes: 60,
    exploration: [],
    explorationBudget: { percent: 0, editionSize: 10, evidenceIds: [] },
  },
});
test("focus raises urgency without displacing multiple explicit goals or a separate review", () => {
  const plan = planLearning(
    context,
    { maxMinutes: 60, maxIntents: 5 },
    [],
    at,
    true,
  );
  assert.ok(plan.intents.some((i) => i.objective.startsWith("Define a quark")));
  assert.ok(plan.intents.some((i) => i.objective.startsWith("Compare quarks")));
  assert.ok(plan.intents.some((i) => i.mode === "revision"));
  assert.ok(
    !plan.intents.some((i) => i.objective.startsWith("Advance current focus")),
  );
  const blocked = planLearning(
    { ...context, effective: { ...context.effective, exclusions: ["matter"] } },
    { maxIntents: 5 },
    [
      {
        userId: "u",
        targetConceptId: "q",
        prerequisiteConceptId: "matter",
        confirmedAt: at,
      },
    ],
    at,
    true,
  );
  assert.equal(blocked.intents.length, 0);
});
test("objective identity is independent of clause order; parent retains backlog and unknown depth", () => {
  const intent = planLearning(
    context,
    { maxMinutes: 60, maxIntents: 5 },
    [],
    at,
    true,
  ).intents.find((i) => i.objective.startsWith("Define"));
  assert.ok(intent);
  const a = buildObjectivePlan(context, intent).plan;
  const b = buildObjectivePlan(context, {
    ...intent,
    objective:
      "Explain why isolated quarks are not observed and define a quark",
  }).plan;
  assert.equal(a.objectiveId, b.objectiveId);
  assert.deepEqual(
    a.facets.map((f) => f.id),
    b.facets.map((f) => f.id),
  );
  assert.equal(a.learnerDepth, "unknown");
  assert.equal(a.facets.length, 2);
  assert.equal(a.sessionFacetIds.length, 1);
  assert.equal(a.planningState, "assessable");
  const unknown = buildObjectivePlan(context, {
    ...intent,
    objective: "Something vague with unclear request",
  }).plan;
  assert.equal(unknown.planningState, "needs-clarification");
  assert.equal(unknown.pendingClauseIds.length, 1);
  const bad = structuredClone(a);
  const first = bad.facets[0];
  assert.ok(first);
  first.afterFacetIds = [first.id];
  assert.throws(() => ObjectivePlan.parse(bad));
});

test("controlled enumerations preserve governing action, purpose and explicit observations", () => {
  const intent = planLearning(
    context,
    { maxMinutes: 60, maxIntents: 5 },
    [],
    at,
    true,
  ).intents.find((i) => i.objective.startsWith("Define"));
  assert.ok(intent);
  const use = buildObjectivePlan(context, {
    ...intent,
    estimatedMinutes: 16,
    objective:
      "Explain how engineers use logs, metrics and traces to locate failures",
  }).plan;
  assert.deepEqual(
    use.facets.flatMap((f) => f.criteria.map((c) => c.object)).sort(),
    ["logs", "metrics", "traces"],
  );
  assert.ok(
    use.facets.every((f) =>
      f.criteria.every(
        (c) =>
          c.subject === "engineers" &&
          c.relation === "applies" &&
          c.conditions.includes("locate failures"),
      ),
    ),
  );
  assert.equal(use.pendingClauseIds.length, 0);
  const evidence = buildObjectivePlan(context, {
    ...intent,
    estimatedMinutes: 12,
    objective:
      "Explain what atoms are, their components and charges, bonding and the experimental evidence for atoms",
  }).plan;
  assert.ok(
    evidence.facets.some(
      (f) => f.role === "definition" && f.criteria[0]?.subject === "atoms",
    ),
  );
  assert.ok(
    evidence.facets.some(
      (f) => f.role === "evidence" && f.criteria.length === 2,
    ),
  );
  assert.ok(
    evidence.facets.some((f) => f.criteria[0]?.subject === "charges of atoms"),
  );
  assert.equal(evidence.pendingClauseIds.length, 3);
  assert.equal(
    evidence.facets.filter((f) => evidence.sessionFacetIds.includes(f.id))
      .length,
    2,
  );
});

test("ambiguous introductory lists stay provisional and temporal questions retain the entire effect", () => {
  const intent = planLearning(
    context,
    { maxMinutes: 60, maxIntents: 5 },
    [],
    at,
    true,
  ).intents.find((i) => i.objective.startsWith("Define"));
  assert.ok(intent);
  const broad = buildObjectivePlan(context, {
    ...intent,
    objective:
      "Explain latency, throughput and capacity in communication systems, including buffers and retry strategies",
  }).plan;
  assert.equal(broad.planningState, "needs-clarification");
  assert.equal(broad.pendingClauseIds.length, 5);
  assert.ok(broad.facets.every((f) => f.criteria.length === 2));
  const causal = buildObjectivePlan(context, {
    ...intent,
    estimatedMinutes: 6,
    objective: "Explain why the device reboots after an expired watchdog timer",
  }).plan;
  assert.equal(causal.planningState, "assessable");
  assert.equal(
    causal.facets[0]?.criteria[0]?.subject,
    "an expired watchdog timer",
  );
  assert.equal(causal.facets[0]?.criteria[0]?.object, "the device reboots");
  assert.equal(causal.facets[0]?.criteria[0]?.relation, "causes");
});

test("exact scoped aliases resolve without guessing; excluded and ambiguous terms remain pending", () => {
  const intent = planLearning(
    context,
    { maxMinutes: 60, maxIntents: 5 },
    [],
    at,
    true,
  ).intents.find((i) => i.objective.startsWith("Define"));
  assert.ok(intent);
  const direct = buildObjectivePlan(context, {
    ...intent,
    objective: "Define a quark",
  }).plan;
  assert.deepEqual(direct.facets[0]?.targetConceptIds, ["q"]);
  const unknown = buildObjectivePlan(context, {
    ...intent,
    objective: "Define quark mixing",
  }).plan;
  assert.deepEqual(unknown.facets[0]?.targetConceptIds, []);
  const ambiguous = buildObjectivePlan(
    {
      ...context,
      topics: [
        ...context.topics,
        {
          id: "amb",
          label: "Different meaning",
          kind: "concept",
          aliases: ["quark"],
        },
      ],
    },
    { ...intent, objective: "Define a quark" },
  ).plan;
  assert.equal(ambiguous.planningState, "needs-clarification");
  const excluded = buildObjectivePlan(
    { ...context, effective: { ...context.effective, exclusions: ["matter"] } },
    { ...intent, objective: "Define matter" },
  ).plan;
  assert.equal(excluded.planningState, "needs-clarification");
});
