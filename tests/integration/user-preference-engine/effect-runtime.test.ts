import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Effect, Either, Layer, TestClock, TestContext } from "effect";
import {
  Events,
  Profiles,
  Topics,
  servicesLayer,
} from "@baymax/user-preference-engine/services";
import { sqliteLayer } from "@baymax/persistence/user-preference-engine";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("Effect programs are lazy and expected failures retain typed errors", async () => {
  const runtime = createRuntime(":memory:");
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

test("Effect TestClock deterministically controls timestamps without wall clock sleeps", async () => {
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
          servicesLayer().pipe(Layer.provide(sqliteLayer(":memory:"))),
          TestContext.TestContext,
        ),
      ),
    ),
  );
});

test("corrupted persisted records are internal errors, not untrusted HTTP input errors", async () => {
  const directory = mkdtempSync(join(tmpdir(), "baymax-corrupt-"));
  const path = join(directory, "db.sqlite");
  const runtime = createRuntime(path);
  const app = createServer(runtime, {
    userId: "user",
    userToken: "synthetic-user-token-00000000000",
  });
  try {
    await runtime.runPromise(
      Effect.flatMap(Profiles, (service) => service.get("user")),
    );
    const db = new DatabaseSync(path);
    db.prepare("UPDATE profile_versions SET snapshot=? WHERE user_id=?").run(
      '{"invalid":true}',
      "user",
    );
    db.close();
    const response = await app.inject({
      url: "/api/v1/context",
      headers: { authorization: "Bearer synthetic-user-token-00000000000" },
    });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.json(), { error: "Internal server error" });
  } finally {
    await app.close();
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});
