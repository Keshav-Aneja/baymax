import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
import { createServer } from "../../support/user-preference-engine/fixture.ts";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
test("behaviour uses distinct evidence, weak signals do not infer, user corrections and exclusions win", async (t) => {
  const store = new TestRepository(await isolatedDatabase(t));
  const token = "behaviour-user-test-token-00000";
  const agent = "behaviour-agent-test-token-0000";
  const app = createServer(store, {
    userId: "u",
    userToken: token,
    agentToken: agent,
  });
  const call = (url: string, payload?: object, t = token) =>
    app.inject({
      method: payload ? "POST" : "GET",
      url,
      headers: { authorization: "Bearer " + t },
      ...(payload ? { payload } : {}),
    });
  const ctx = async () =>
    LearnerContext.parse((await call("/api/v1/context")).json());
  const time = "2027-01-01T00:00:00Z";
  const event = (
    id: string,
    contentId: string,
    action: string,
    topicId = "systems",
  ) => ({
    id,
    occurredAt: time,
    type: "interaction.observed",
    topicId,
    contentId,
    action,
    metadata: {
      source: { name: "Test Journal", kind: "publication" },
      format: "research-paper",
    },
  });
  try {
    await call("/api/v1/topics", {
      id: "systems",
      label: "Systems",
      kind: "topic",
      aliases: [],
    });
    await call("/api/v1/topics", {
      id: "excluded",
      label: "Excluded",
      kind: "topic",
      aliases: [],
    });
    assert.equal(
      (await call("/api/v1/events", event("open", "a", "opened"))).statusCode,
      201,
    );
    assert.deepEqual((await ctx()).profile.behaviour, []);
    for (let i = 0; i < 3; i++)
      await call("/api/v1/events", event("repeat-" + i, "same", "useful"));
    assert.equal(
      (await ctx()).profile.behaviour.find((s) => s.dimension === "topic")
        ?.samples,
      1,
    );
    assert.equal((await ctx()).effective.interests.length, 0);
    await call("/api/v1/events", event("b", "b", "saved"));
    await call("/api/v1/events", event("c", "c", "useful"));
    let c = await ctx();
    assert.equal(c.effective.interests[0]?.origin, "inferred");
    assert.equal(c.effective.interests[0]?.confidence, 0.6);
    assert.equal(
      c.effective.behaviour.find((s) => s.dimension === "source")
        ?.recommendation,
      "prefer",
    );
    assert.equal(
      (await call("/api/v1/events", event("c", "c", "useful"))).json()
        .duplicate,
      true,
    );
    const correction = {
      id: "ignore",
      occurredAt: time,
      type: "behaviour.corrected",
      dimension: "topic",
      key: "systems",
      ignored: true,
    };
    assert.equal(
      (await call("/api/v1/events", correction, agent)).statusCode,
      403,
    );
    assert.equal((await call("/api/v1/events", correction)).statusCode, 201);
    assert.equal((await ctx()).effective.interests.length, 0);
    await call("/api/v1/events", event("d", "d", "useful"));
    assert.equal((await ctx()).effective.interests.length, 0);
    await call("/api/v1/events", {
      ...correction,
      id: "allow",
      ignored: false,
    });
    assert.equal((await ctx()).effective.interests.length, 1);
    await call("/api/v1/events", {
      id: "explicit",
      occurredAt: time,
      type: "preference.declared",
      topicId: "excluded",
      value: "excluded",
    });
    for (let i = 0; i < 3; i++)
      await call(
        "/api/v1/events",
        event("ex-" + i, "ex-" + i, "useful", "excluded"),
      );
    c = await ctx();
    assert.deepEqual(c.effective.exclusions, ["excluded"]);
    assert.equal(
      c.effective.interests.some((p) => p.topicId === "excluded"),
      false,
    );
    for (let i = 0; i < 3; i++)
      await call(
        "/api/v1/events",
        event("depth-" + i, "depth-" + i, "too-basic"),
      );
    c = await ctx();
    assert.equal(
      c.effective.behaviour.find((s) => s.dimension === "depth")
        ?.recommendation,
      "advanced",
    );
    await call("/api/v1/events", {
      id: "explicit-depth",
      occurredAt: time,
      type: "preferences.reviewed",
      expectedVersion: c.profile.version,
      changes: [{ kind: "depth", value: "introductory" }],
    });
    assert.equal(
      (await ctx()).effective.behaviour.some((s) => s.dimension === "depth"),
      false,
    );
  } finally {
    await app.close();
    await store.close();
  }
});
