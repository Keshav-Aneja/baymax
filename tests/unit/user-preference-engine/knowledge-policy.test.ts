import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeEvaluator } from "@baymax/user-preference-engine/policies/knowledge";
import {
  assessmentTime as date,
  question,
} from "../../support/user-preference-engine/assessment-fixtures.ts";
test("delayed demonstrated recall is required for mastery, not inflated repeated immediate answers", async () => {
  const evaluator = new KnowledgeEvaluator(),
    records = ["q1", "q2", "q3"].map((id) => ({
      event: {
        id: "a-" + id,
        type: "assessment.answered" as const,
        questionId: id,
        choiceIndex: 0,
        occurredAt: date,
      },
      question: question(id),
      recordedAt: date,
    }));
  assert.equal(evaluator.evaluate(records)[0]?.level, "familiar");
  const recall = {
    ...records[0]!,
    event: { ...records[0]!.event, id: "recall" },
    recordedAt: "2027-01-03T00:00:00Z",
  };
  assert.equal(evaluator.evaluate([...records, recall])[0]?.level, "mastered");
  assert.deepEqual(evaluator.evaluate([...records, recall])[0]?.recall, {
    attempts: 1,
    correct: 1,
  });
});
