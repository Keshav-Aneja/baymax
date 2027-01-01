import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
const occurredAt = "2027-01-01T00:00:00Z";
test("adjacency, cross-domain links, budget, feedback and exclusion keep exploration separate", async (t) => {
  const store = new TestRepository(await isolatedDatabase(t));
  try {
    for (const [id, label, parentId] of [
      ["db", "Databases", undefined],
      ["indexing", "Indexing", "db"],
      ["lsm", "LSM trees", "db"],
      ["physics", "Physics", undefined],
      ["entropy", "Entropy", "physics"],
      ["no", "Excluded concept", "db"],
    ] as const)
      await store.addTopic({
        id,
        label,
        kind: parentId ? "concept" : "topic",
        aliases: [],
        parentId,
      });
    await store.record("u", "user", {
      id: "interest",
      occurredAt,
      type: "preferences.reviewed",
      expectedVersion: 0,
      changes: [
        {
          kind: "interest",
          topic: "indexing",
          value: "interested",
          priority: "high",
          mode: "learn",
        },
        {
          kind: "interest",
          topic: "no",
          value: "excluded",
          priority: "normal",
          mode: "learn",
        },
      ],
    });
    await store.record("u", "user", {
      id: "budget",
      occurredAt,
      type: "exploration.budget",
      percent: 30,
      editionSize: 10,
    });
    await store.record("u", "user", {
      id: "relation",
      occurredAt,
      type: "exploration.linked",
      fromTopicId: "indexing",
      toTopicId: "entropy",
      reason: "Information ordering and entropy connect different domains.",
    });
    let c = await store.build("u");
    assert.equal(c.effective.exploration.length, 3);
    assert.equal(c.effective.exploration[0]?.topicId, "entropy");
    assert.equal(c.effective.exploration[0]?.relationship, "related");
    assert.ok(c.effective.exploration.some((x) => x.topicId === "lsm"));
    assert.ok(!c.effective.exploration.some((x) => x.topicId === "no"));
    assert.ok(c.effective.exploration[0]?.evidenceIds.includes("relation"));
    const previous = c.profile.version;
    await store.record("u", "user", {
      id: "feedback",
      occurredAt,
      type: "exploration.feedback",
      topicId: "entropy",
      rating: "not-interesting",
    });
    c = await store.build("u");
    assert.ok(!c.effective.exploration.some((x) => x.topicId === "entropy"));
    assert.equal(c.profile.preferences.length, 2);
    assert.ok(
      (await store.build("u", previous)).effective.exploration.some(
        (x) => x.topicId === "entropy",
      ),
    );
    await store.record("u", "user", {
      id: "reset",
      occurredAt,
      type: "exploration.feedback",
      topicId: "entropy",
      rating: "reset",
    });
    assert.ok(
      (await store.build("u")).effective.exploration.some(
        (x) => x.topicId === "entropy",
      ),
    );
    await store.record("u", "user", {
      id: "positive",
      occurredAt,
      type: "exploration.feedback",
      topicId: "entropy",
      rating: "interesting",
    });
    assert.equal((await store.build("u")).profile.preferences.length, 2);
    await store.record("u", "user", {
      id: "zero",
      occurredAt,
      type: "exploration.budget",
      percent: 0,
      editionSize: 10,
    });
    assert.deepEqual((await store.build("u")).effective.exploration, []);
    await assert.rejects(
      async () =>
        await store.record("u", "agent", {
          id: "agent",
          occurredAt,
          type: "exploration.budget",
          percent: 40,
          editionSize: 10,
        }),
    );
  } finally {
    await store.close();
  }
});
