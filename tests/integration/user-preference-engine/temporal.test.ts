import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
import { activeContext } from "@baymax/user-preference-engine/policies/temporal";
const time = "2027-01-01T00:00:00Z";
test("temporary focus does not pollute long-term profile; explicit time/depth overrides expire and retain old versions", async (t) => {
  const store = new TestRepository(await isolatedDatabase(t));
  try {
    await store.addTopic({
      id: "temp",
      kind: "concept",
      label: "Temporary topic",
      aliases: [],
    });
    await store.record("u", "user", {
      id: "base",
      type: "preferences.reviewed",
      expectedVersion: 0,
      occurredAt: time,
      changes: [{ kind: "depth", value: "technical" }],
    });
    for (let i = 0; i < 3; i++)
      await store.record("u", "user", {
        id: "temp-" + i,
        occurredAt: time,
        type: "interaction.observed",
        topicId: "temp",
        contentId: "item-" + i,
        action: "useful",
        metadata: { scope: "temporary" },
      });
    let c = await store.build("u");
    assert.equal(c.profile.preferences.length, 0);
    assert.equal(c.profile.behaviour.length, 0);
    assert.deepEqual(c.effective.focusPriorities, ["temp"]);
    const set = await store.record("u", "user", {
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
    c = await store.build("u");
    assert.equal(c.effective.learningBudgetMinutes, 5);
    assert.equal(c.effective.content.depth?.value, "introductory");
    assert.equal(c.profile.contentPreferences.depth?.value, "technical");
    const historical = await store.build("u", set.profileVersion);
    await assert.rejects(
      async () =>
        await store.record("u", "agent", {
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
    await store.record("u", "user", {
      id: "clear",
      occurredAt: time,
      type: "context.cleared",
      key: "session",
    });
    assert.equal(
      (await store.build("u")).effective.learningBudgetMinutes,
      null,
    );
    assert.equal(
      (await store.build("u")).effective.content.depth?.value,
      "technical",
    );
    assert.deepEqual(await store.build("u", set.profileVersion), historical);
    const later = new Date(
      Date.parse(
        c.profile.context.find((x) => x.key === "session")!.expiresAt,
      ) + 1,
    ).toISOString();
    assert.equal(
      activeContext(c.profile, later, () => false).learningBudgetMinutes,
      null,
    );
  } finally {
    await store.close();
  }
});
