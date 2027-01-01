import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  LearnerContext,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
import { createServer } from "../../support/user-preference-engine/fixture.ts";

const userToken = "user-test-token-00000000000000000000";
const agentToken = "agent-test-token-0000000000000000000";
const time = "2027-01-01T00:00:00Z";
const topic = {
  id: "agent-verification",
  kind: "topic" as const,
  label: "Agent verification",
  aliases: ["Verification of agents"],
};
const interaction: IntelligenceEvent = {
  id: "reading-1",
  occurredAt: time,
  type: "reading.recorded",
  topicId: topic.id,
  contentId: "article-1",
  action: "completed",
};
test("Phase 1 HTTP contract, authority, deduplication, traceability and durable restart", async (t) => {
  const path = await isolatedDatabase(t);
  let store = new TestRepository(path);
  const config = { userId: "learner", userToken, agentToken };
  let app = createServer(store, config);
  const call = (
    method: "GET" | "POST",
    url: string,
    payload?: unknown,
    token = userToken,
  ) =>
    app.inject({
      method,
      url,
      headers: { authorization: "Bearer " + token },
      ...(payload !== undefined ? { payload: payload as object } : {}),
    });
  try {
    assert.equal(
      (await app.inject({ url: "/api/v1/context" })).statusCode,
      401,
    );
    assert.equal(
      (await call("POST", "/api/v1/topics", topic, agentToken)).statusCode,
      403,
    );
    assert.equal((await call("POST", "/api/v1/topics", topic)).statusCode, 201);
    assert.equal(
      (
        await call("GET", "/api/v1/topics/resolve?q=Verification%20of%20agents")
      ).json().id,
      topic.id,
    );
    assert.equal(
      (await call("POST", "/api/v1/topics", { ...topic, id: "other" }))
        .statusCode,
      409,
    );
    assert.equal(
      (
        await call("POST", "/api/v1/events", {
          ...interaction,
          topicId: "missing",
        })
      ).statusCode,
      400,
    );
    const first = await call("POST", "/api/v1/events", interaction);
    assert.equal(first.statusCode, 201);
    assert.equal(first.json().profileVersion, 0);
    const dup = await call("POST", "/api/v1/events", interaction);
    assert.equal(dup.statusCode, 200);
    assert.equal(dup.json().duplicate, true);
    assert.equal(
      (
        await call("POST", "/api/v1/events", {
          ...interaction,
          action: "saved",
        })
      ).statusCode,
      409,
    );
    const inference = {
      id: "infer-1",
      occurredAt: time,
      type: "preference.inferred",
      topicId: topic.id,
      value: "interested",
      confidence: 0.7,
      evidenceIds: [interaction.id],
    };
    assert.equal(
      (await call("POST", "/api/v1/events", inference)).statusCode,
      403,
    );
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          { ...inference, evidenceIds: ["missing"] },
          agentToken,
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (await call("POST", "/api/v1/events", inference, agentToken)).json()
        .profileVersion,
      1,
    );
    const declared = {
      id: "declared-1",
      occurredAt: time,
      type: "preference.declared",
      topicId: topic.id,
      value: "excluded",
    };
    assert.equal(
      (await call("POST", "/api/v1/events", declared, agentToken)).statusCode,
      403,
    );
    assert.equal(
      (await call("POST", "/api/v1/events", declared)).json().profileVersion,
      2,
    );
    const denied = await call(
      "POST",
      "/api/v1/events",
      { ...inference, id: "infer-2" },
      agentToken,
    );
    assert.equal(denied.json().outcome, "protected");
    assert.equal(denied.json().profileVersion, 2);
    const ctx = LearnerContext.parse(
      (await call("GET", "/api/v1/context", undefined, agentToken)).json(),
    );
    assert.equal(ctx.profile.preferences[0]?.value, "excluded");
    assert.deepEqual(ctx.evidenceIds, ["declared-1"]);
    assert.equal(
      (await call("GET", "/api/v1/evidence/declared-1")).json().actor,
      "user",
    );
    assert.equal((await call("GET", "/api/v1/evidence")).json().length, 4);
    const historical = (await call("GET", "/api/v1/context?version=1")).json();
    assert.equal(historical.profile.preferences[0].origin, "inferred");
    assert.deepEqual(historical.evidenceIds, ["infer-1", "reading-1"]);
    assert.deepEqual(
      (await call("GET", "/api/v1/profile/versions"))
        .json()
        .map((r: { version: number }) => r.version),
      [2, 1, 0],
    );
    assert.equal(
      (await call("GET", "/api/v1/context?version=99")).statusCode,
      404,
    );
    assert.equal(
      (
        await call("POST", "/api/v1/events", {
          ...declared,
          id: "bad",
          actor: "user",
        })
      ).statusCode,
      400,
    );
    assert.equal((await store.profile("another-user")).preferences.length, 0);
    assert.equal(
      await store.findEvidence("another-user", "declared-1"),
      undefined,
    );
    await app.close();
    await store.close();
    store = new TestRepository(path);
    app = createServer(store, config);
    assert.equal(
      (await call("GET", "/api/v1/context")).json().profile.version,
      2,
    );
    assert.deepEqual(
      (await call("GET", "/api/v1/context?version=1")).json(),
      historical,
    );
    assert.equal(
      (await call("POST", "/api/v1/events", interaction)).json().duplicate,
      true,
    );
  } finally {
    await app.close();
    await store.close();
  }
});
test("registry parent and aliases, atomic rejection, immutable profile history", async (t) => {
  const store = new TestRepository(await isolatedDatabase(t));
  try {
    await store.addTopic(topic);
    await store.addTopic({
      id: "test-invariants",
      label: "Test invariants",
      kind: "concept",
      aliases: ["Invariants"],
      parentId: topic.id,
    });
    assert.equal((await store.resolve("  invariants "))?.id, "test-invariants");
    await assert.rejects(
      async () =>
        await store.addTopic({
          id: "duplicate",
          label: "Invariants",
          kind: "topic",
          aliases: [],
        }),
    );
    assert.equal((await store.topics()).length, 2);
    await assert.rejects(
      async () =>
        await store.addTopic({
          id: "x",
          label: "X",
          kind: "concept",
          aliases: [],
          parentId: "y",
        }),
    );
    await store.record("u", "user", {
      id: "e",
      occurredAt: time,
      type: "preference.declared",
      topicId: "test-invariants",
      value: "interested",
    });
    assert.equal((await store.build("u")).topics.length, 2);
    assert.deepEqual((await store.build("u", 0)).topics, []);
  } finally {
    await store.close();
  }
});
