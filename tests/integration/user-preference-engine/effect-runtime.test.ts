import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { PostgresDatabase } from "@baymax/persistence/postgres";
import { Effect, Either, Layer, TestClock, TestContext } from "effect";
import {
  Events,
  Profiles,
  Topics,
  servicesLayer,
} from "@baymax/user-preference-engine/services";
import { postgresRepositories } from "@baymax/persistence/postgres";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("Effect programs are lazy and expected failures retain typed errors", async (t) => {
  const runtime = createRuntime(await isolatedDatabase(t));
  try {
    const add = Effect.flatMap(Topics, (service) =>
      service.add({ id: "topic", label: "Topic", aliases: [], kind: "topic" }),
    );
    assert.deepEqual(
      await runtime.runPromise(
        Effect.flatMap(Topics, (service) => service.list()),
      ),
      [],
    );
    await runtime.runPromise(add);
    const result = await runtime.runPromise(
      Effect.either(
        Effect.flatMap(Events, (service) =>
          service.record("user", "agent", {
            id: "denied",
            occurredAt: "2027-01-01T00:00:00.000Z",
            type: "preference.declared",
            topicId: "topic",
            value: "interested",
          }),
        ),
      ),
    );
    assert.ok(Either.isLeft(result));
    assert.equal(result.left._tag, "DomainError");
    if (result.left._tag === "DomainError")
      assert.equal(result.left.kind, "Forbidden");
    assert.deepEqual(
      await runtime.runPromise(
        Effect.flatMap(Events, (service) => service.evidence("user")),
      ),
      [],
    );
  } finally {
    await runtime.dispose();
  }
});

test("Effect TestClock deterministically controls timestamps without wall clock sleeps", async (t) => {
  const at = "2027-01-01T12:30:00.000Z";
  const program = Effect.gen(function* () {
    yield* TestClock.setTime(Date.parse(at));
    const profiles = yield* Profiles;
    assert.equal((yield* profiles.get("user")).updatedAt, at);
    const topics = yield* Topics;
    yield* topics.add({
      id: "topic",
      label: "Topic",
      kind: "topic",
      aliases: [],
    });
    const events = yield* Events;
    yield* events.record("user", "user", {
      id: "event",
      type: "preference.declared",
      topicId: "topic",
      value: "interested",
      occurredAt: at,
    });
    assert.equal((yield* profiles.get("user")).updatedAt, at);
    assert.equal((yield* events.find("user", "event"))?.recordedAt, at);
  });
  await Effect.runPromise(
    program.pipe(
      Effect.provide(
        Layer.merge(
          servicesLayer().pipe(
            Layer.provide(postgresRepositories(await isolatedDatabase(t))),
          ),
          TestContext.TestContext,
        ),
      ),
    ),
  );
});

test("corrupted persisted records are internal errors, not untrusted HTTP input errors", async (t) => {
  const path = await isolatedDatabase(t);
  const runtime = createRuntime(path);
  const app = createServer(runtime, {
    userId: "user",
    userToken: "synthetic-user-token-00000000000",
  });
  try {
    await runtime.runPromise(
      Effect.flatMap(Profiles, (service) => service.get("user")),
    );
    const db = new PostgresDatabase(path);
    await db.session.execute(
      "UPDATE profile_versions SET snapshot=$1 WHERE user_id=$2",
      ['{"invalid":true}', "user"],
    );
    await db.close();
    const response = await app.inject({
      url: "/api/v1/context",
      headers: { authorization: "Bearer synthetic-user-token-00000000000" },
    });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.json(), { error: "Internal server error" });
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test("concurrent PostgreSQL runtimes atomically deduplicate writes and preserve every profile version", async (t) => {
  const url = await isolatedDatabase(t);
  const left = createRuntime(url);
  const right = createRuntime(url);
  try {
    await left.runPromise(
      Effect.flatMap(Topics, (topics) =>
        topics.add({
          id: "concurrent",
          label: "Concurrent",
          kind: "topic",
          aliases: [],
        }),
      ),
    );
    const event = {
      id: "same-event",
      type: "preference.declared" as const,
      topicId: "concurrent",
      value: "interested" as const,
      occurredAt: "2027-01-01T00:00:00.000Z",
    };
    const results = await Promise.all(
      [left, right].map((runtime) =>
        runtime.runPromise(
          Effect.flatMap(Events, (events) => events.record("u", "user", event)),
        ),
      ),
    );
    assert.equal(results.filter((result) => result.duplicate).length, 1);
    assert.ok(results.every((result) => result.profileVersion === 1));
    await Promise.all(
      [left, right].map((runtime, index) =>
        runtime.runPromise(
          Effect.flatMap(Events, (events) =>
            events.record("u", "user", { ...event, id: "unique-" + index }),
          ),
        ),
      ),
    );
    const profile = await left.runPromise(
      Effect.flatMap(Profiles, (profiles) => profiles.get("u")),
    );
    assert.equal(profile.version, 3);
    const history = await left.runPromise(
      Effect.flatMap(Profiles, (profiles) => profiles.versions("u")),
    );
    assert.deepEqual(
      history.map((version) => version.version),
      [3, 2, 1, 0],
    );
  } finally {
    await Promise.all([left.dispose(), right.dispose()]);
  }
});
