import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  LearningOffer,
  SessionView,
  ResultReceipt,
} from "@baymax/contracts/learning-sessions";
import {
  LearnerContext,
  AssessmentAnswerResponse,
} from "@baymax/contracts/user-preference-engine";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { researchCall } from "../../support/research-curation/fixture.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";
import { prepareQueue } from "../../support/learning-sessions/queue.fixture.ts";
const token = "synthetic-benchmark-token-0000000000",
  agentToken = "synthetic-agent-token-00000000000000",
  userId = "benchmark-learner";
test("approved queue lesson is served, exposure does not change mastery, wrong answer links once, stale lesson fails closed", async () => {
  const db = await createTestDatabase(),
    replay = learningReplay("Queue", [], []),
    runtime = createRuntime(
      db.url,
      undefined,
      undefined,
      replay.layer,
      {},
      undefined,
      "phase06",
    );
  const app = createServer(runtime, { userId, userToken: token, agentToken }),
    call = (path: string, payload?: object) => request(app, path, payload);
  try {
    assert.deepEqual(await call("/learning/capability"), { enabled: true });
    const f = await prepareQueue(call);
    assert.equal(f.handoff.status, "ready", JSON.stringify(f.handoff));
    assert.deepEqual(await call("/learning/materials", f.material), {
      id: f.material.id,
      revision: f.material.revision,
    });
    assert.equal(
      (
        await researchCall(
          app,
          "/learning/materials",
          { ...f.material, revision: "wrong", checkId: "missing" },
          token,
        )
      ).statusCode,
      409,
    );
    assert.equal(
      (
        await researchCall(
          app,
          "/learning/next",
          { maxMinutes: 10 },
          agentToken,
        )
      ).statusCode,
      403,
    );
    const before = LearnerContext.parse(await call("/context"));
    const offer = LearningOffer.parse(
      await call("/learning/next", { maxMinutes: 10 }),
    );
    assert.equal(offer.kind, "offer", JSON.stringify(offer));
    if (offer.kind !== "offer") return;
    const input = {
      id: randomUUID(),
      runId: offer.runId,
      unitId: offer.unitId,
    };
    const view = SessionView.parse(await call("/learning/sessions", input));
    assert.deepEqual(await call("/learning/sessions", input), view);
    assert.equal(view.question.id, f.question.id);
    assert.ok(!("correctIndex" in view.question));
    assert.ok(!("explanation" in view.question));
    assert.ok(view.blocks.some((b) => b.kind === "example"));
    const prefix = "/learning/sessions/" + view.id;
    const opened = { id: randomUUID(), kind: "opened" };
    assert.deepEqual(await call(prefix + "/events", opened), {
      id: opened.id,
      duplicate: false,
    });
    assert.deepEqual(await call(prefix + "/events", opened), {
      id: opened.id,
      duplicate: true,
    });
    await call(prefix + "/events", { id: randomUUID(), kind: "completed" });
    assert.equal(
      LearnerContext.parse(await call("/context")).profile.version,
      before.profile.version,
    );
    assert.deepEqual(
      LearnerContext.parse(await call("/context")).profile.knowledge,
      before.profile.knowledge,
    );
    const answer = {
      id: randomUUID(),
      occurredAt: new Date().toISOString(),
      questionId: f.question.id,
      choiceIndex: 1,
    };
    const grade = AssessmentAnswerResponse.parse(
      await call("/assessments/answer", answer),
    );
    assert.equal(grade.feedback.correct, false);
    assert.equal(
      AssessmentAnswerResponse.parse(await call("/assessments/answer", answer))
        .duplicate,
      true,
    );
    const result = ResultReceipt.parse(
      await call(prefix + "/result", { eventId: answer.id }),
    );
    assert.equal(result.duplicate, false);
    assert.equal(result.profileVersion, grade.profileVersion);
    assert.equal(
      ResultReceipt.parse(
        await call(prefix + "/result", { eventId: answer.id }),
      ).duplicate,
      true,
    );
    assert.equal(
      (await researchCall(app, "/learning/sessions", input, token)).statusCode,
      409,
    );
    assert.equal(
      LearningOffer.parse(await call("/learning/next", { maxMinutes: 10 }))
        .kind,
      "unavailable",
    );
    const after = LearnerContext.parse(await call("/context"));
    assert.equal(after.profile.knowledge[0]?.attempts, 1);
    assert.equal(after.profile.knowledge[0]?.misconceptions[0]?.active, true);
    replay.assertConsumed();
  } finally {
    await app.close();
    await runtime.dispose();
    await db.close();
  }
});

test("current source revision and owner boundary withhold stale material and rollback hides lessons", async () => {
  const db = await createTestDatabase(),
    replay = learningReplay("Queue", [], []),
    runtime = createRuntime(
      db.url,
      undefined,
      undefined,
      replay.layer,
      {},
      undefined,
      "phase06",
    );
  const app = createServer(runtime, { userId, userToken: token, agentToken }),
    call = (path: string, payload?: object) => request(app, path, payload);
  const otherRuntime = createRuntime(
      db.url,
      undefined,
      undefined,
      replay.layer,
      {},
      undefined,
      "phase06",
    ),
    other = createServer(otherRuntime, {
      userId: "other-owner",
      userToken: token,
    });
  const legacyRuntime = createRuntime(
      db.url,
      undefined,
      undefined,
      replay.layer,
    ),
    legacy = createServer(legacyRuntime, { userId, userToken: token });
  try {
    const f = await prepareQueue(call);
    const offer = LearningOffer.parse(
      await call("/learning/next", { maxMinutes: 10 }),
    );
    assert.equal(offer.kind, "offer");
    if (offer.kind !== "offer") return;
    assert.equal(
      LearningOffer.parse(await call("/learning/next", { maxMinutes: 1 })).kind,
      "unavailable",
    );
    const input = {
      id: randomUUID(),
      runId: offer.runId,
      unitId: offer.unitId,
    };
    assert.equal(
      (await researchCall(other, "/learning/materials", f.material, token))
        .statusCode,
      409,
    );
    assert.equal(
      (await researchCall(other, "/learning/sessions", input, token))
        .statusCode,
      409,
    );
    assert.equal(
      (
        await researchCall(
          app,
          "/learning/materials",
          {
            ...f.material,
            revision: "false-promise",
            outcome: "Unrelated promised skill",
          },
          token,
        )
      ).statusCode,
      400,
    );
    assert.deepEqual(await request(legacy, "/learning/capability"), {
      enabled: false,
    });
    assert.equal(
      LearningOffer.parse(
        await request(legacy, "/learning/next", { maxMinutes: 10 }),
      ).kind,
      "unavailable",
    );
    await f.importVersion(
      "The revised queue description no longer describes redelivery.",
    );
    assert.equal(
      (await researchCall(app, "/learning/sessions", input, token)).statusCode,
      409,
    );
    assert.equal(
      LearningOffer.parse(await call("/learning/next", { maxMinutes: 10 }))
        .kind,
      "unavailable",
    );
  } finally {
    await app.close();
    await runtime.dispose();
    await other.close();
    await otherRuntime.dispose();
    await legacy.close();
    await legacyRuntime.dispose();
    await db.close();
  }
});
