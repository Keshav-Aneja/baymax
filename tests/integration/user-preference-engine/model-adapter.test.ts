import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer, Either } from "effect";
import { z } from "zod";
import { AgentClient, agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { createModelInterpreter } from "../../../apps/backend/src/modules/user-preference-engine/adapters/model-interpreter.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import {
  LearnerContext,
  Proposal,
} from "@baymax/contracts/user-preference-engine";

const config = { baseUrl: "http://127.0.0.1:11434/v1", model: "local-test" };
const reply = (value: unknown) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
function interpreter(transport: typeof fetch, input: string) {
  return Effect.flatMap(AgentClient, (client) =>
    createModelInterpreter(client).interpret(input),
  ).pipe(
    Effect.provide(
      agentClientLayer(config).pipe(Layer.provide(httpClientLayer(transport))),
    ),
  );
}
test("model adapter validates structured response and sends only the supplied instruction; malformed response rejected", async () => {
  let received: unknown;
  const mocked: typeof fetch = async (url, init) => {
    assert.equal(String(url), "http://127.0.0.1:11434/v1/chat/completions");
    assert.equal(init?.redirect, "error");
    received = JSON.parse(String(init?.body));
    return reply({
      changes: [{ kind: "depth", value: "advanced" }],
      warnings: [],
    });
  };
  const result = await Effect.runPromise(
    interpreter(mocked, "Prefer advanced material"),
  );
  assert.deepEqual(result.changes, [{ kind: "depth", value: "advanced" }]);
  const message = z
    .object({
      messages: z.array(z.object({ role: z.string(), content: z.string() })),
    })
    .parse(received)
    .messages.at(-1);
  assert.equal(message?.content, "Prefer advanced material");
  const bad: typeof fetch = async () =>
    reply({ changes: [{ kind: "depth", value: "invalid" }], warnings: [] });
  const failure = await Effect.runPromise(
    Effect.either(interpreter(bad, "advanced")),
  );
  assert.ok(Either.isLeft(failure));
  assert.equal(failure.left.kind, "InterpretationFailed");
});

test("real HTTP route invokes configured shared AI client only by explicit request and does not mutate learner profile", async (t) => {
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return reply({
      changes: [{ kind: "depth", value: "advanced" }],
      warnings: [],
    });
  };
  const runtime = createRuntime(await isolatedDatabase(t), config, transport);
  const token = "synthetic-token-for-model-tests-0000";
  const app = createServer(runtime, { userId: "learner", userToken: token });
  const api = (url: string, payload?: object) =>
    app.inject({
      url,
      headers: { authorization: "Bearer " + token },
      method: payload ? "POST" : "GET",
      ...(payload ? { payload } : {}),
    });
  try {
    assert.deepEqual((await api("/api/v1/preferences/capabilities")).json(), {
      modelAvailable: true,
    });
    assert.equal(
      (
        await api("/api/v1/preferences/interpret", {
          input: "Prefer technical content",
        })
      ).statusCode,
      200,
    );
    assert.equal(calls, 0);
    const response = await api("/api/v1/preferences/interpret", {
      input: "Prefer advanced material",
      useModel: true,
    });
    assert.equal(response.statusCode, 200);
    assert.equal(Proposal.parse(response.json()).interpreter, "model");
    assert.equal(calls, 1);
    const context = LearnerContext.parse((await api("/api/v1/context")).json());
    assert.equal(context.profile.version, 0);
    assert.deepEqual(context.profile.preferences, []);
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test("invalid model output maps to interpret failure without leaking provider payload", async (t) => {
  const token = "synthetic-model-failure-token-0000";
  const transport: typeof fetch = async () =>
    reply({
      changes: [{ kind: "depth", value: "secret-invalid-provider-value" }],
      warnings: [],
    });
  const runtime = createRuntime(await isolatedDatabase(t), config, transport);
  const app = createServer(runtime, { userId: "learner", userToken: token });
  try {
    const response = await app.inject({
      url: "/api/v1/preferences/interpret",
      method: "POST",
      headers: { authorization: "Bearer " + token },
      payload: { input: "Material", useModel: true },
    });
    assert.equal(response.statusCode, 422);
    assert.equal(
      response.body.includes("secret-invalid-provider-value"),
      false,
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
