import test from "node:test";
import assert from "node:assert/strict";
import { TestRepository } from "./testkit/fixture.ts";
import { createServer } from "./testkit/fixture.ts";
import { KnowledgeEvaluator } from "@baymax/user-intelligence/policies/knowledge";
import type { AssessmentQuestion } from "@baymax/contracts";
const token = "knowledge-user-test-token-00000",
  agent = "knowledge-agent-test-token-00000",
  date = "2027-01-01T00:00:00Z";
const question = (id: string): AssessmentQuestion => ({
  id,
  conceptId: "indexing",
  prompt: "What is an index for?",
  options: ["Efficient lookup", "Encryption"],
  correctIndex: 0,
  explanation: "Indexes support lookup.",
  misconceptions: ["", "Index as encryption"],
});
test("knowledge requires scored concept answers, distinct evidence and misconception correction", async () => {
  const store = new TestRepository(":memory:"),
    app = createServer(store, {
      userId: "u",
      userToken: token,
      agentToken: agent,
    });
  const api = (url: string, payload?: object, t = token) =>
    app.inject({
      url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + t },
      ...(payload ? { payload } : {}),
    });
  const get = async () => (await api("/api/v1/context")).json();
  const answer = (id: string, questionId: string, choiceIndex: number) => ({
    id,
    questionId,
    choiceIndex,
    occurredAt: date,
  });
  try {
    await api("/api/v1/topics", {
      id: "indexing",
      label: "Indexing",
      kind: "concept",
      aliases: [],
    });
    await api("/api/v1/events", {
      id: "interest",
      type: "preference.declared",
      topicId: "indexing",
      value: "interested",
      occurredAt: date,
    });
    await api("/api/v1/events", {
      id: "read",
      type: "interaction.observed",
      topicId: "indexing",
      contentId: "paper",
      action: "completed",
      occurredAt: date,
    });
    assert.equal((await get()).profile.knowledge.length, 0);
    assert.equal((await get()).effective.knowledgeGaps[0].reason, "unassessed");
    for (const id of ["q1", "q2", "q3"])
      assert.equal(
        (await api("/api/v1/assessments/questions", question(id))).statusCode,
        201,
      );
    const visible = (await api("/api/v1/assessments/questions")).json()[0];
    assert.equal("correctIndex" in visible, false);
    assert.equal("explanation" in visible, false);
    assert.equal(
      (await api("/api/v1/assessments/answer", answer("bad", "q1", 0), agent))
        .statusCode,
      403,
    );
    assert.equal(
      (await api("/api/v1/assessments/answer", answer("invalid", "q1", 4)))
        .statusCode,
      400,
    );
    const wrong = await api(
      "/api/v1/assessments/answer",
      answer("a1", "q1", 1),
    );
    assert.equal(wrong.json().feedback.correct, false);
    let c = await get();
    assert.equal(c.profile.knowledge[0].misconceptions[0].active, true);
    await api("/api/v1/assessments/answer", answer("a2", "q1", 0));
    await api("/api/v1/assessments/answer", answer("a3", "q1", 0));
    c = await get();
    assert.equal(c.profile.knowledge[0].distinctQuestions, 1);
    assert.equal(c.profile.knowledge[0].level, "developing");
    assert.equal(c.profile.knowledge[0].misconceptions[0].active, false);
    await api("/api/v1/assessments/answer", answer("a4", "q2", 0));
    await api("/api/v1/assessments/answer", answer("a5", "q3", 0));
    c = await get();
    assert.equal(c.profile.knowledge[0].level, "familiar");
    assert.equal(
      (await api("/api/v1/assessments/answer", answer("a5", "q3", 0))).json()
        .duplicate,
      true,
    );
    assert.equal((await get()).profile.knowledge[0].attempts, 5);
  } finally {
    await app.close();
    await store.close();
  }
});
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
