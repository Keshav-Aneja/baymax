import assert from "node:assert/strict";
import test from "node:test";
import { validPlan } from "@baymax/research-curation-engine/policies/brief";
import { nextQuestions } from "@baymax/research-curation-engine/policies/investigation";
import type {
  ResearchBrief,
  ResearchPlan,
  QuestionResult,
} from "@baymax/contracts/research-curation";

const at = "2027-01-01T00:00:00Z";
const plan: ResearchPlan = {
  questions: [
    { id: "a", question: "Mechanism?", query: "consensus", dependsOn: [] },
    {
      id: "b",
      question: "Evidence?",
      query: "consensus evidence",
      dependsOn: [],
    },
    {
      id: "c",
      question: "Tradeoffs?",
      query: "consensus tradeoffs",
      dependsOn: ["a", "b"],
    },
  ],
  completionCriteria: ["Preserve evidence"],
};
test("research question graph accepts parallel independent questions and rejects cycles and missing dependencies", () => {
  assert.equal(validPlan(plan), true);
  assert.equal(
    validPlan({
      ...plan,
      questions: plan.questions.map((q) =>
        q.id === "a" ? { ...q, dependsOn: ["c"] } : q,
      ),
    }),
    false,
  );
  assert.equal(
    validPlan({
      ...plan,
      questions: plan.questions.map((q) =>
        q.id === "a" ? { ...q, dependsOn: ["unknown"] } : q,
      ),
    }),
    false,
  );
  assert.equal(
    validPlan({ ...plan, questions: [...plan.questions, plan.questions[0]!] }),
    false,
  );
  const brief: ResearchBrief = {
    userId: "u",
    runId: "run",
    opportunityId: "op",
    profileVersion: 1,
    objective: "Consensus",
    knownConceptIds: [],
    targetConceptIds: [],
    preferredSourceTypes: [],
    depth: "standard",
    budget: {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    },
    plan,
    planner: "deterministic",
    createdAt: at,
  };
  const result = (id: string): QuestionResult => ({
    userId: "u",
    runId: "run",
    questionId: id,
    status: "retrieved",
    documentLimit: 1,
    documents: [],
    updatedAt: at,
  });
  assert.deepEqual(
    nextQuestions(brief, []).map((q) => q.id),
    ["a", "b"],
  );
  assert.deepEqual(
    nextQuestions(brief, [result("a"), result("b")]).map((q) => q.id),
    ["c"],
  );
});
