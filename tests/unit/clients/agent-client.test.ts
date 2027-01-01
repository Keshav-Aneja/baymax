import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer, Either } from "effect";
import { z } from "zod";
import { AgentClient, agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";

const config = {
  baseUrl: "https://example.invalid/v1",
  model: "test",
  apiKey: "synthetic-test-key",
};

test("one agent client serves distinct typed schemas without coupling to any feature", async () => {
  let calls = 0;
  const mock: typeof fetch = async (_url, init) => {
    calls++;
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer synthetic-test-key",
    );
    const body = calls === 1 ? { title: "topic" } : { score: 0.75 };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(body) } }],
    });
  };
  const program = Effect.gen(function* () {
    const agent = yield* AgentClient;
    const first = yield* agent.generateStructured({
      messages: [{ role: "user", content: "title" }],
      schema: z.object({ title: z.string() }),
    });
    const second = yield* agent.generateStructured({
      messages: [{ role: "user", content: "score" }],
      schema: z.object({ score: z.number() }),
    });
    assert.equal(first.title, "topic");
    assert.equal(second.score, 0.75);
  });
  await Effect.runPromise(
    program.pipe(
      Effect.provide(
        agentClientLayer(config).pipe(Layer.provide(httpClientLayer(mock))),
      ),
    ),
  );
  assert.equal(calls, 2);
});

test("insecure configuration and provider status surface typed failures without retrying", async () => {
  let calls = 0;
  const mock: typeof fetch = async () => {
    calls++;
    return new Response("private provider body", { status: 429 });
  };
  const request = Effect.flatMap(AgentClient, (s) =>
    s.generateStructured({
      messages: [{ role: "user", content: "test" }],
      schema: z.object({ score: z.number() }),
    }),
  );
  const invalid = await Effect.runPromise(
    Effect.either(
      request.pipe(
        Effect.provide(
          agentClientLayer({
            ...config,
            baseUrl: "http://example.invalid",
          }).pipe(Layer.provide(httpClientLayer(mock))),
        ),
      ),
    ),
  );
  assert.ok(Either.isLeft(invalid));
  assert.equal(invalid.left.kind, "invalid-configuration");
  assert.equal(calls, 0);
  const result = await Effect.runPromise(
    Effect.either(
      request.pipe(
        Effect.provide(
          agentClientLayer(config).pipe(Layer.provide(httpClientLayer(mock))),
        ),
      ),
    ),
  );
  assert.ok(Either.isLeft(result));
  assert.equal(result.left.kind, "provider-error");
  assert.equal(result.left.status, 429);
  assert.equal(calls, 1);
});

test("interrupting an Effect aborts the underlying provider request", async () => {
  let aborted = false;
  let startRequest: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    startRequest = resolve;
  });
  const transport: typeof fetch = async (_url, init) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      assert.ok(signal);
      signal.addEventListener(
        "abort",
        () => {
          aborted = true;
          reject(new Error("aborted"));
        },
        { once: true },
      );
      startRequest();
    });
  const controller = new AbortController();
  const program = Effect.flatMap(AgentClient, (client) =>
    client.generateStructured({
      messages: [{ role: "user", content: "test" }],
      schema: z.object({ answer: z.string() }),
    }),
  ).pipe(
    Effect.provide(
      agentClientLayer(config).pipe(Layer.provide(httpClientLayer(transport))),
    ),
  );
  const result = Effect.runPromise(program, { signal: controller.signal });
  const rejection = assert.rejects(result);
  await started;
  controller.abort();
  await rejection;
  assert.equal(aborted, true);
});
