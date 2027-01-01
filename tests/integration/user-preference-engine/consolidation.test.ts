import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { PostgresDatabase } from "@baymax/persistence/postgres";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
import { createServer } from "../../support/user-preference-engine/fixture.ts";
import { scheduledConsolidation } from "../../support/user-preference-engine/fixture.ts";
import { CompactContext } from "@baymax/contracts/user-preference-engine";
const time = "2027-01-01T00:00:00Z",
  user = "consolidation-user-token-0000000",
  agent = "consolidation-agent-token-000000";
test("consolidation preserves explicit exclusions, flags disagreement, yields bounded compact context and supports daily idempotency", async (t) => {
  const path = await isolatedDatabase(t);
  let store = new TestRepository(path),
    app = createServer(store, {
      userId: "u",
      userToken: user,
      agentToken: agent,
    });
  const call = (url: string, payload?: object, token = user) =>
    app.inject({
      method: payload ? "POST" : "GET",
      url,
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  try {
    for (const id of ["ban-one", "ban-two", "liked", "older", "paused"])
      await store.addTopic({ id, label: id, kind: "topic", aliases: [] });
    const declaration = async (
      topicId: string,
      value: "excluded" | "interested",
    ) =>
      await store.record("u", "user", {
        id: "declare-" + topicId,
        occurredAt: time,
        type: "preference.declared",
        topicId,
        value,
      });
    await declaration("ban-one", "excluded");
    await declaration("ban-two", "excluded");
    await declaration("liked", "interested");
    await declaration("paused", "interested");
    await store.record("u", "user", {
      id: "pause",
      occurredAt: time,
      type: "preferences.reviewed",
      expectedVersion: 4,
      changes: [
        { kind: "interest-status", topic: "paused", status: "paused" },
        {
          kind: "source",
          source: "Blocked journal",
          sourceKind: "publication",
          value: "exclude",
        },
      ],
    });
    for (let i = 0; i < 3; i++)
      for (const [topicId, action] of [
        ["ban-one", "useful"],
        ["older", "useful"],
        ["liked", "not-useful"],
      ] as const)
        await store.record("u", "user", {
          id: topicId + "-" + i,
          occurredAt: time,
          type: "interaction.observed",
          topicId,
          contentId: topicId + "-article-" + i,
          action,
          metadata: {},
        });
    assert.equal(
      (await store.build("u")).profile.preferences.find(
        (p) => p.topicId === "older",
      )?.origin,
      "inferred",
    );
    // Move the older interaction ingestion timestamps back in the disposable fixture, not client event clocks.
    const database = new PostgresDatabase(path);
    await database.session.execute(
      "UPDATE evidence SET recorded_at='2000-01-01T00:00:00.000Z' WHERE user_id='u' AND id LIKE 'older-%'",
    );
    await database.close();
    const pre = (await store.profile("u")).version;
    assert.equal(
      (
        await call(
          "/api/v1/events",
          {
            id: "agent-bad",
            occurredAt: time,
            type: "profile.consolidate",
            mode: "manual",
          },
          agent,
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await call("/api/v1/events", {
          id: "user-bad",
          occurredAt: time,
          type: "profile.consolidate",
          mode: "scheduled",
        })
      ).statusCode,
      403,
    );
    const first = await scheduledConsolidation(
      store,
      "u",
      new Date("2027-01-01T05:00:00Z"),
    );
    assert.equal(first.profileVersion, pre + 1);
    assert.equal(
      (
        await scheduledConsolidation(
          store,
          "u",
          new Date("2027-01-01T08:00:00Z"),
        )
      ).duplicate,
      true,
    );
    let c = await store.build("u");
    assert.ok(
      c.profile.consolidation?.staleInferencesRemoved.includes("older"),
    );
    assert.ok(
      c.profile.consolidation?.conflicts.some((x) => x.topicId === "ban-one"),
    );
    assert.ok(
      c.profile.consolidation?.conflicts.some((x) => x.topicId === "liked"),
    );
    assert.ok(c.effective.exclusions.includes("ban-one"));
    assert.equal(
      (await store.findEvidence("u", first.eventId))?.actor,
      "system",
    );
    assert.equal(
      (await store.build("u", pre)).profile.preferences.find(
        (p) => p.topicId === "older",
      )?.origin,
      "inferred",
    );
    const compact = CompactContext.parse(
      (await call("/api/v1/context/compact?limit=1", undefined, agent)).json(),
    );
    assert.deepEqual(compact.exclusions, ["ban-one", "ban-two"]);
    assert.ok(compact.restrictedTopicIds.includes("paused"));
    assert.equal(compact.excludedSources[0]?.source, "Blocked journal");
    assert.equal(compact.conflicts.length, 1);
    assert.ok(compact.truncated.includes("conflicts"));
    assert.ok(compact.evidenceIds.length > 0);
    await store.record("u", "user", {
      id: "correct",
      occurredAt: time,
      type: "behaviour.corrected",
      dimension: "topic",
      key: "ban-one",
      ignored: true,
    });
    await call("/api/v1/events", {
      id: "manual",
      occurredAt: time,
      type: "profile.consolidate",
      mode: "manual",
    });
    c = await store.build("u");
    assert.ok(
      !c.profile.consolidation?.conflicts.some((x) => x.topicId === "ban-one"),
    );
    assert.ok(c.effective.exclusions.includes("ban-one"));
    await app.close();
    await store.close();
    store = new TestRepository(path);
    app = createServer(store, {
      userId: "u",
      userToken: user,
      agentToken: agent,
    });
    assert.deepEqual(
      (await store.build("u")).profile.consolidation,
      c.profile.consolidation,
    );
    assert.equal(
      (
        await scheduledConsolidation(
          store,
          "u",
          new Date("2027-01-01T23:00:00Z"),
        )
      ).duplicate,
      true,
    );
  } finally {
    await app.close();
    await store.close();
  }
});
