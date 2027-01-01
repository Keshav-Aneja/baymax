import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LearningPlan } from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-learning-planner-token-000000000";
const at = "2027-01-01T00:00:00Z";
test("versioned Layer 1 goals feed a persistent ordered learning plan without modifying the profile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-learn-")),
    path = join(dir, "db.sqlite");
  const runtime = createRuntime(path),
    otherRuntime = createRuntime(path),
    app = createServer(runtime, { userId: "a", userToken: token }),
    other = createServer(otherRuntime, { userId: "b", userToken: token });
  const call = (url: string, payload?: object, second = false) =>
    (second ? other : app).inject({
      url: "/api/v1" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  const base = "/knowledge/learning";
  try {
    for (const [id, label] of [
      ["storage", "Storage pages"],
      ["lsm", "LSM compaction"],
    ]) {
      assert.equal(
        (await call("/topics", { id, label, kind: "concept", aliases: [] }))
          .statusCode,
        201,
      );
    }
    const event = {
      id: "review",
      occurredAt: at,
      type: "preferences.reviewed",
      expectedVersion: 0,
      changes: [
        {
          kind: "goal",
          topic: "lsm",
          mode: "mastery",
          objective: "Understand compaction",
          status: "active",
        },
        {
          kind: "interest",
          topic: "storage",
          value: "interested",
          priority: "normal",
          mode: "learn",
        },
      ],
    };
    assert.equal((await call("/events", event)).statusCode, 201);
    const edge = { targetConceptId: "lsm", prerequisiteConceptId: "storage" };
    assert.equal((await call(base + "/prerequisites", edge)).statusCode, 200);
    assert.equal(
      (
        await call(base + "/prerequisites", {
          targetConceptId: "storage",
          prerequisiteConceptId: "lsm",
        })
      ).statusCode,
      400,
    );
    const plan = LearningPlan.parse(
      (await call(base + "/plan", { maxMinutes: 10 })).json(),
    );
    assert.equal(plan.profileVersion, 1);
    assert.deepEqual(
      plan.intents.map((i) => i.targetConceptIds[0]),
      ["storage", "lsm"],
    );
    assert.equal(
      LearningPlan.parse(
        (await call(base + "/plan", { maxMinutes: 10 })).json(),
      ).id,
      plan.id,
    );
    assert.equal(
      LearningPlan.array().parse((await call(base + "/plans")).json()).length,
      1,
    );
    assert.equal(
      LearningPlan.array().parse(
        (await call(base + "/plans", undefined, true)).json(),
      ).length,
      0,
    );
    assert.equal((await call("/context")).json().profile.version, 1);
    assert.equal(
      (
        await call("/events", {
          id: "exclude",
          occurredAt: at,
          type: "preference.declared",
          topicId: "storage",
          value: "excluded",
        })
      ).statusCode,
      201,
    );
    const revised = LearningPlan.parse(
      (await call(base + "/plan", { maxMinutes: 10 })).json(),
    );
    assert.equal(revised.profileVersion, 2);
    assert.equal(revised.intents.length, 0);
    assert.equal(revised.deferred[0]?.reason, "blocked-prerequisite");
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
