import test from "node:test";
import assert from "node:assert/strict";
import { TestRepository } from "./testkit/fixture.ts";
import {
  activeContext,
  inferenceFresh,
} from "@baymax/user-intelligence/policies/temporal";
const time = "2027-01-01T00:00:00Z";
test("temporary focus does not pollute long-term profile; explicit time/depth overrides expire and retain old versions", async () => {
  const store = new TestRepository(":memory:");
  try {
    store.addTopic({
      id: "temp",
      kind: "concept",
      label: "Temporary topic",
      aliases: [],
    });
    store.record("u", "user", {
      id: "base",
      type: "preferences.reviewed",
      expectedVersion: 0,
      occurredAt: time,
      changes: [{ kind: "depth", value: "technical" }],
    });
    for (let i = 0; i < 3; i++)
      store.record("u", "user", {
        id: "temp-" + i,
        occurredAt: time,
        type: "interaction.observed",
        topicId: "temp",
        contentId: "item-" + i,
        action: "useful",
        metadata: { scope: "temporary" },
      });
    let c = store.build("u");
    assert.equal(c.profile.preferences.length, 0);
    assert.equal(c.profile.behaviour.length, 0);
    assert.deepEqual(c.effective.focusPriorities, ["temp"]);
    const set = store.record("u", "user", {
      id: "session",
      occurredAt: time,
      type: "context.set",
      setting: {
        key: "session",
        kind: "session",
        label: "Five minute session",
        budgetMinutes: 5,
        depthOverride: "introductory",
        ttlMinutes: 60,
      },
    });
    c = store.build("u");
    assert.equal(c.effective.learningBudgetMinutes, 5);
    assert.equal(c.effective.content.depth?.value, "introductory");
    assert.equal(c.profile.contentPreferences.depth?.value, "technical");
    const historical = store.build("u", set.profileVersion);
    assert.throws(() =>
      store.record("u", "agent", {
        id: "agent",
        occurredAt: time,
        type: "context.set",
        setting: {
          key: "agent",
          kind: "session",
          label: "Invalid",
          ttlMinutes: 10,
        },
      }),
    );
    store.record("u", "user", {
      id: "clear",
      occurredAt: time,
      type: "context.cleared",
      key: "session",
    });
    assert.equal(store.build("u").effective.learningBudgetMinutes, null);
    assert.equal(store.build("u").effective.content.depth?.value, "technical");
    assert.deepEqual(store.build("u", set.profileVersion), historical);
    const later = new Date(
      Date.parse(
        c.profile.context.find((x) => x.key === "session")!.expiresAt,
      ) + 1,
    ).toISOString();
    assert.equal(
      activeContext(c.profile, later, () => false).learningBudgetMinutes,
      null,
    );
    assert.equal(inferenceFresh([time], "2027-01-29T00:00:00Z"), true);
    assert.equal(inferenceFresh([time], "2027-02-01T00:00:00Z"), false);
  } finally {
    await store.close();
  }
});
