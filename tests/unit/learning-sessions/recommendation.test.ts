import { isTransferAttempt } from "../../../packages/learning-session-engine/src/modules/sessions/transfer.policy.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { Effect, TestClock, TestContext, Clock } from "effect";
import type { ValidatedUnit } from "@baymax/learning-session-engine/authority";
import {
  recommend,
  objectiveKey,
} from "@baymax/learning-session-engine/policies/recommendation";
import {
  Material,
  type SessionSnapshot,
  type SessionEvent,
} from "@baymax/contracts/learning-sessions";
import {
  LearnerContext,
  KnowledgeState,
  Goal,
} from "@baymax/contracts/user-preference-engine";
import { at, context } from "../../support/learning-engine/targeted-fixture.ts";
function unit(
  id: string,
  concept = "cache",
  minutes = 4,
  level: "introductory" | "intermediate" | "technical" = "introductory",
): ValidatedUnit {
  const ref = {
    documentId: "doc",
    documentVersion: 1,
    field: "description",
    start: 0,
    end: 5,
    exactText: "Cache",
    criterionId: "c1",
  };
  return {
    runId: "run-" + id,
    unitId: "unit-" + id,
    profileVersion: 1,
    remainingFacetIds: [],
    contentRevision: "content-" + id,
    outcome: "Understand " + concept,
    scope: "ready",
    omissions: [],
    minutes,
    material: {
      ownerId: "owner",
      questionRevision: "q-rev-" + id,
      createdAt: at,
      material: Material.parse({
        id,
        revision: "v1",
        conceptId: concept,
        outcome: "Understand " + concept,
        criterionIds: ["c1"],
        planVersion: "plan",
        level,
        requiredConceptIds: [],
        blocks: [{ kind: "explanation", text: "Cache", support: [ref] }],
        checkId: "q-" + id,
        answerSupport: [ref],
        review: { version: "r1", reviewedAt: at, approved: true },
      }),
    },
    blocks: [],
    question: {
      id: "q-" + id,
      conceptId: concept,
      prompt: "What is it?",
      options: ["A", "B"],
    },
    criterionIds: ["c1"],
    createdAt: at,
    goalTopicIds: [concept],
    origin: "learning_plan",
  };
}
function snapshot(u: ValidatedUnit): SessionSnapshot {
  return {
    id: "s-" + u.unitId,
    ownerId: "owner",
    runId: u.runId,
    unitId: u.unitId,
    materialId: u.material.material.id,
    materialRevision: u.material.material.revision,
    contentRevision: u.contentRevision,
    profileVersion: 1,
    questionId: u.question.id,
    questionRevision: u.material.questionRevision,
    conceptId: u.material.material.conceptId,
    objectiveKey: objectiveKey(u),
    minutes: u.minutes,
    level: u.material.material.level,
    criterionIds: u.criterionIds,
    why: "Reason",
    scope: "ready",
    createdAt: at,
  };
}
const result = (s: SessionSnapshot): SessionEvent => ({
  id: "result-" + s.id,
  ownerId: "owner",
  sessionId: s.id,
  kind: "result",
  recordedAt: at,
  eventId: "answer-" + s.id,
  profileVersion: 2,
  transfer: false,
});
const state = (
  conceptId: string,
  level: "developing" | "mastered",
  wrong = false,
) =>
  KnowledgeState.parse({
    conceptId,
    level,
    score: 0.5,
    confidence: 0.5,
    distinctQuestions: 1,
    attempts: 1,
    recall: { attempts: 0, correct: 0 },
    misconceptions: wrong
      ? [{ label: "Misunderstanding", active: true, evidenceIds: ["answer"] }]
      : [],
    evidenceIds: ["answer"],
    updatedAt: at,
    nextReviewAt: "2027-01-02T00:00:00Z",
  });
function learner(patch: Partial<LearnerContext["effective"]>) {
  return LearnerContext.parse({
    ...context,
    effective: { ...context.effective, ...patch },
  });
}
test("fit, exclusion, current version, and active goal outrank an unrelated convenient offer", () => {
  const goal = Goal.parse({
    topicId: "cache",
    mode: "mastery",
    objective: "Learn cache",
    status: "active",
    origin: "explicit",
    confidence: 1,
    evidenceIds: ["goal-evidence"],
    updatedAt: at,
  });
  const ctx = learner({ goals: [goal] });
  const a = unit("a"),
    b = unit("b", "network", 1);
  assert.equal(
    recommend([b, a], ctx, [], [], { maxMinutes: 4 }, at).unit?.unitId,
    a.unitId,
  );
  assert.equal(
    recommend([b, a], ctx, [], [], { maxMinutes: 1 }, at).unit?.unitId,
    b.unitId,
  );
  assert.equal(
    recommend(
      [a],
      learner({ exclusions: ["cache"] }),
      [],
      [],
      { maxMinutes: 10 },
      at,
    ).offer.kind,
    "unavailable",
  );
  assert.equal(
    recommend(
      [{ ...a, profileVersion: 0 }],
      ctx,
      [],
      [],
      { maxMinutes: 10 },
      at,
    ).offer.kind,
    "unavailable",
  );
});
test("repetition suppression, alternate misconception repair, objective-local feedback", () => {
  const a = unit("a"),
    b = unit("b"),
    other = unit("other", "network"),
    s = snapshot(a),
    events = [result(s)];
  assert.equal(
    recommend([b], context, [s], events, { maxMinutes: 10 }, at).offer.kind,
    "unavailable",
  );
  const wrong = learner({ knowledge: [state("cache", "developing", true)] });
  assert.equal(
    recommend([a, b], wrong, [s], events, { maxMinutes: 10 }, at).unit?.unitId,
    b.unitId,
  );
  const feedback: SessionEvent = {
    id: "feedback",
    ownerId: "owner",
    sessionId: s.id,
    kind: "feedback",
    value: "too_basic",
    recordedAt: at,
  };
  const technical = unit("technical", "cache", 4, "technical");
  assert.equal(
    recommend(
      [b, technical],
      context,
      [s],
      [...events, feedback],
      { maxMinutes: 10, preference: "challenge" },
      at,
    ).unit?.unitId,
    technical.unitId,
  );
  assert.equal(
    recommend([other], context, [s], [feedback], { maxMinutes: 10 }, at).unit
      ?.unitId,
    other.unitId,
  );
});
test("mastered concept becomes a due recall only after clock advances", async () => {
  const a = unit("a"),
    ctx = learner({ knowledge: [state("cache", "mastered")] });
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* TestClock.setTime(Date.parse(at));
      const now = () =>
        Effect.map(Clock.currentTimeMillis, (t) => new Date(t).toISOString());
      assert.equal(
        recommend([a], ctx, [], [], { maxMinutes: 10 }, yield* now()).offer
          .kind,
        "unavailable",
      );
      yield* TestClock.adjust("25 hours");
      assert.equal(
        recommend([a], ctx, [], [], { maxMinutes: 10 }, yield* now()).offer
          .kind,
        "offer",
      );
    }).pipe(Effect.provide(TestContext.TestContext)),
  );
});

test("transfer needs a fresh authoritative question on the same outcome, not a repeated answer or unrelated lesson", () => {
  const original = snapshot(unit("a")),
    fresh = snapshot(unit("b")),
    unrelated = snapshot(unit("u", "network"));
  assert.equal(
    isTransferAttempt(fresh, [original, fresh], [result(original)]),
    true,
  );
  assert.equal(
    isTransferAttempt(
      fresh,
      [original, fresh],
      [result(original), result(fresh)],
    ),
    false,
  );
  assert.equal(
    isTransferAttempt(unrelated, [original, unrelated], [result(original)]),
    false,
  );
  assert.equal(isTransferAttempt(fresh, [original, fresh], []), false);
});
test("a ready waiting goal is not starved by repeated continuation of another goal", () => {
  const goals = ["cache", "network"].map((topicId) =>
    Goal.parse({
      topicId,
      mode: "mastery",
      objective: "Learn " + topicId,
      status: "active",
      origin: "explicit",
      confidence: 1,
      evidenceIds: ["goal-evidence"],
      updatedAt: at,
    }),
  );
  const ctx = learner({ goals }),
    a = unit("a"),
    b = unit("b", "network"),
    old = snapshot({ ...a, outcome: "Prior cache facet" });
  const served = { ...result(old), recordedAt: "2027-01-03T12:00:00Z" };
  const selected = recommend(
    [a, b],
    ctx,
    [old],
    [served],
    { maxMinutes: 10 },
    "2027-01-04T00:00:00Z",
  );
  assert.equal(selected.unit?.unitId, b.unitId);
  assert.equal(selected.reasonCode, "starvation");
});
