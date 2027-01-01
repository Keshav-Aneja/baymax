import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { PostgresDatabase } from "@baymax/persistence/postgres";
import {
  LearnerContext,
  Proposal,
  type Change,
} from "@baymax/contracts/user-preference-engine";
import { TestRepository } from "../../support/user-preference-engine/fixture.ts";
import { createServer } from "../../support/user-preference-engine/fixture.ts";

const time = "2027-01-01T00:00:00Z",
  userToken = "test-user-token-0000000000000000000",
  agentToken = "test-agent-token-000000000000000000";
const declaration =
  "I want to learn more about AI agents, particularly verification and reliability. Avoid generic AI news. Prefer technical content and practical examples.";
test("Phase 2 natural-language interpretation to review to versioned context, including update policies", async (t) => {
  const dbPath = await isolatedDatabase(t);
  let store = new TestRepository(dbPath);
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
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  const getContext = async (version?: number) =>
    LearnerContext.parse(
      (
        await call(
          "GET",
          "/api/v1/context" +
            (version === undefined ? "" : "?version=" + version),
        )
      ).json(),
    );
  const review = (
    id: string,
    changes: Change[],
    expectedVersion: number,
    sourceText?: string,
  ) => ({
    id,
    occurredAt: time,
    type: "preferences.reviewed",
    changes,
    expectedVersion,
    sourceText,
  });
  try {
    // Existing canonical alias is reused, no duplicate topic is created.
    await call("POST", "/api/v1/topics", {
      id: "agent-verification",
      label: "Agent verification",
      kind: "concept",
      aliases: ["Verification"],
    });
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/preferences/interpret",
          { input: declaration },
          agentToken,
        )
      ).statusCode,
      403,
    );
    const response = await call("POST", "/api/v1/preferences/interpret", {
      input: declaration,
    });
    assert.equal(response.statusCode, 200);
    const proposal = Proposal.parse(response.json());
    assert.equal(proposal.baseVersion, 0);
    assert.equal(proposal.interpreter, "rules");
    assert.equal(proposal.warnings.length, 0);
    assert.deepEqual(
      proposal.changes
        .filter((c) => c.kind === "interest")
        .map((c) => [c.topic, c.value]),
      [
        ["AI agents", "interested"],
        ["agent-verification", "interested"],
        ["Agent reliability", "interested"],
        ["generic AI news", "excluded"],
      ],
    );
    assert.equal((await getContext()).profile.version, 0);
    assert.equal((await store.topics()).length, 1);
    assert.equal((await store.evidence("learner")).length, 0);
    const first = review("review-1", proposal.changes, 0, proposal.input);
    assert.equal(
      (await call("POST", "/api/v1/events", first, agentToken)).statusCode,
      403,
    );
    assert.equal(
      (await call("POST", "/api/v1/events", first)).json().profileVersion,
      1,
    );
    assert.equal(
      (await call("POST", "/api/v1/events", first)).json().duplicate,
      true,
    );
    assert.equal(
      (
        await call("POST", "/api/v1/events", {
          ...first,
          sourceText: "altered",
        })
      ).statusCode,
      409,
    );
    let c = await getContext();
    assert.equal(c.effective.interests.length, 3);
    assert.equal(c.effective.exclusions.length, 1);
    assert.equal(c.effective.content.depth?.value, "technical");
    assert.deepEqual(c.effective.content.styles?.value, ["practical"]);
    assert.equal(
      c.profile.preferences.find((p) => p.topicId === "agent-verification")
        ?.priority,
      "high",
    );
    assert.deepEqual(c.evidenceIds, ["review-1"]);
    assert.equal(
      (await call("GET", "/api/v1/evidence/review-1")).json().event.sourceText,
      declaration,
    );
    // Multi-dimension update in one snapshot, different learning goals.
    const second = Proposal.parse(
      (
        await call("POST", "/api/v1/preferences/interpret", {
          input:
            "Goal is to master agent verification. Goal is to explore astrophysics. Prefer publications: Quanta Magazine. Avoid authors: Example Writer. Prefer research papers and newsletters.",
        })
      ).json(),
    );
    assert.equal(second.warnings.length, 0);
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review("review-2", second.changes, 1, second.input),
        )
      ).json().profileVersion,
      2,
    );
    c = await getContext();
    assert.equal(c.effective.goals.length, 2);
    assert.deepEqual(
      c.effective.goals.map((g) => g.mode),
      ["mastery", "exploration"],
    );
    assert.equal(
      c.effective.sources.find((s) => s.source === "Quanta Magazine")?.value,
      "prefer",
    );
    assert.equal(
      c.effective.sources.find((s) => s.source === "Example Writer")?.value,
      "exclude",
    );
    assert.deepEqual(c.effective.content.formats?.value, [
      "research-paper",
      "newsletter",
    ]);
    // Stale review and invalid mixed operation never partially mutate the registry/ledger.
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review(
            "stale",
            [
              {
                kind: "interest",
                topic: "stale topic",
                value: "interested",
                priority: "normal",
                mode: "learn",
              },
            ],
            1,
          ),
        )
      ).statusCode,
      409,
    );
    assert.equal(await store.resolve("stale topic"), undefined);
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review(
            "invalid",
            [
              {
                kind: "interest",
                topic: "rollback topic",
                value: "interested",
                priority: "normal",
                mode: "learn",
              },
              { kind: "interest-status", topic: "missing", status: "paused" },
            ],
            2,
          ),
        )
      ).statusCode,
      404,
    );
    assert.equal(await store.resolve("rollback topic"), undefined);
    assert.equal(await store.findEvidence("learner", "invalid"), undefined);
    // Lifecycle and authority: paused and removed interests are absent from effective context and cannot be silently restored by an agent.
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review(
            "pause",
            [
              {
                kind: "interest-status",
                topic: "Verification",
                status: "paused",
              },
            ],
            2,
          ),
        )
      ).json().profileVersion,
      3,
    );
    c = await getContext();
    assert.equal(
      c.effective.interests.some((x) => x.topicId === "agent-verification"),
      false,
    );
    assert.equal(
      c.effective.goals.some((x) => x.topicId === "agent-verification"),
      false,
    );
    assert.equal(
      c.profile.preferences.find((x) => x.topicId === "agent-verification")
        ?.status,
      "paused",
    );
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review(
            "resume",
            [
              {
                kind: "interest-status",
                topic: "agent-verification",
                status: "active",
              },
            ],
            3,
          ),
        )
      ).json().profileVersion,
      4,
    );
    assert.equal(
      (
        await call(
          "POST",
          "/api/v1/events",
          review(
            "remove",
            [
              {
                kind: "interest-status",
                topic: "agent-verification",
                status: "removed",
              },
            ],
            4,
          ),
        )
      ).json().profileVersion,
      5,
    );
    const read = {
      id: "read-1",
      type: "reading.recorded",
      topicId: "agent-verification",
      occurredAt: time,
      contentId: "paper",
      action: "completed",
    };
    assert.equal((await call("POST", "/api/v1/events", read)).statusCode, 201);
    const inference = {
      id: "infer-1",
      type: "preference.inferred",
      topicId: "agent-verification",
      occurredAt: time,
      value: "interested",
      confidence: 1,
      evidenceIds: ["read-1"],
    };
    assert.equal(
      (await call("POST", "/api/v1/events", inference, agentToken)).json()
        .outcome,
      "protected",
    );
    assert.equal((await getContext()).profile.version, 5);
    assert.equal((await getContext(1)).effective.interests.length, 3);
    assert.equal(
      (
        await call("POST", "/api/v1/preferences/interpret", {
          input: "I prefer no videos.",
        })
      ).json().changes.length,
      0,
    );
    assert.equal(
      (
        await call("POST", "/api/v1/preferences/interpret", {
          input: "The weather is nice.",
        })
      ).json().warnings.length,
      1,
    );
    assert.equal(
      (
        await call("POST", "/api/v1/preferences/interpret", {
          input: "hello",
          useModel: true,
        })
      ).statusCode,
      400,
    );
    const before = await getContext();
    await app.close();
    await store.close();
    store = new TestRepository(dbPath);
    app = createServer(store, config);
    assert.deepEqual(await getContext(), before);
    assert.equal((await getContext(0)).profile.preferences.length, 0);
  } finally {
    await app.close();
    await store.close();
  }
});
test("exclusion suppresses a descendant and goals in downstream effective context", async (t) => {
  const store = new TestRepository(await isolatedDatabase(t));
  try {
    await store.addTopic({ id: "ai", label: "AI", kind: "topic", aliases: [] });
    await store.addTopic({
      id: "agents",
      label: "Agents",
      kind: "concept",
      aliases: [],
      parentId: "ai",
    });
    await store.record("u", "user", {
      id: "evt",
      occurredAt: time,
      type: "preferences.reviewed",
      expectedVersion: 0,
      changes: [
        {
          kind: "interest",
          topic: "AI",
          value: "excluded",
          priority: "normal",
          mode: "learn",
        },
        {
          kind: "interest",
          topic: "Agents",
          value: "interested",
          priority: "high",
          mode: "mastery",
        },
        {
          kind: "goal",
          topic: "Agents",
          mode: "mastery",
          objective: "Understand agent systems",
          status: "active",
        },
      ],
    });
    const ctx = await store.build("u");
    assert.deepEqual(ctx.effective.exclusions, ["ai"]);
    assert.deepEqual(ctx.effective.interests, []);
    assert.deepEqual(ctx.effective.goals, []);
    assert.equal(ctx.profile.preferences.length, 2);
  } finally {
    await store.close();
  }
});
test("Phase 1 on-disk snapshots load with Phase 2 defaults and remain version-addressable", async (t) => {
  const path = await isolatedDatabase(t);
  let store = new TestRepository(path);
  await store.profile("u");
  await store.close();
  const db = new PostgresDatabase(path);
  await db.session.execute(
    "UPDATE profile_versions SET snapshot=$1 WHERE user_id=$2 AND version=0",
    [
      JSON.stringify({
        userId: "u",
        version: 0,
        updatedAt: time,
        preferences: [],
        goals: [],
        knowledge: [],
        behaviour: [],
        context: [],
        exploration: [],
      }),
      "u",
    ],
  );
  await db.close();
  store = new TestRepository(path);
  try {
    const context = await store.build("u", 0);
    assert.equal(context.contractVersion, 7);
    assert.deepEqual(context.profile.contentPreferences, {});
    assert.deepEqual(context.profile.sourcePreferences, []);
  } finally {
    await store.close();
  }
});
