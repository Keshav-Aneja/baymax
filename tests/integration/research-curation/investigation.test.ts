import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Fiber } from "effect";
import { Investigation } from "@baymax/contracts/research-curation";
import { InvestigationEngine } from "@baymax/research-curation-engine/services";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("bounded local research persists brief and exact source versions and resumes idempotently after restart", async (t) => {
  const url = await isolatedDatabase(t);
  let runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  const otherRuntime = createRuntime(url),
    other = createServer(otherRuntime, {
      userId: "other",
      userToken: researchToken,
    });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 1,
      maxIterations: 1,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    const result = await researchCall(
      app,
      "/research/runs/" + run.id + "/investigate",
      {},
    );
    assert.equal(result.statusCode, 200, result.body);
    const first = Investigation.parse(result.json());
    assert.equal(first.run.status, "analyzing");
    assert.equal(first.brief?.planner, "deterministic");
    assert.equal(first.run.usage.maxDocuments, 1);
    assert.equal(first.run.usage.maxIterations, 1);
    assert.equal(
      first.results.filter((item) => item.status === "retrieved").length,
      1,
    );
    assert.ok(first.results.some((item) => item.status === "unresolved"));
    assert.equal(first.results.flatMap((item) => item.documents).length, 1);
    assert.equal(
      first.results.flatMap((item) => item.documents)[0]?.document.scope,
      "user:u",
    );
    assert.equal(
      (await researchCall(other, "/research/runs/" + run.id + "/investigation"))
        .statusCode,
      404,
    );
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(url);
    app = createServer(runtime, { userId: "u", userToken: researchToken });
    assert.deepEqual(
      Investigation.parse(
        (
          await researchCall(
            app,
            "/research/runs/" + run.id + "/investigate",
            {},
          )
        ).json(),
      ),
      first,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});

test("opt-in research planner uses the shared agent client with a bounded request and invalid DAG fallback", async (t) => {
  const url = await isolatedDatabase(t);
  let calls = 0;
  const transport: typeof fetch = async (_input, init) => {
    calls++;
    assert.equal(typeof init?.body, "string");
    const body: unknown = JSON.parse(String(init?.body));
    assert.ok(
      body &&
        typeof body === "object" &&
        "max_completion_tokens" in body &&
        typeof body.max_completion_tokens === "number" &&
        body.max_completion_tokens <= 512,
    );
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                questions: [
                  {
                    id: "loop",
                    question: "Question",
                    query: "consensus",
                    dependsOn: ["loop"],
                  },
                ],
                completionCriteria: ["research"],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const runtime = createRuntime(
    url,
    {
      baseUrl: "http://127.0.0.1:9999/v1",
      model: "fixture",
      researchPricing: {
        inputMicrosPerMillion: 1_000_000,
        outputMicrosPerMillion: 2_000_000,
      },
    },
    transport,
  );
  const app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 10000,
      maxCostMicros: 10000,
    });
    const result = await researchCall(
      app,
      "/research/runs/" + run.id + "/investigate",
      { useModel: true },
    );
    assert.equal(result.statusCode, 200, result.body);
    const investigation = Investigation.parse(result.json());
    assert.equal(calls, 1);
    assert.equal(investigation.brief?.planner, "fallback");
    assert.ok(
      investigation.run.usage.maxTokens > 0 &&
        investigation.run.usage.maxTokens <= run.budget.maxTokens,
    );
    assert.ok(
      investigation.run.usage.maxCostMicros <= run.budget.maxCostMicros,
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test(
  "interruption releases lease; a reserved model call is not repeated during resume",
  { timeout: 15000 },
  async (t) => {
    const url = await isolatedDatabase(t);
    let calls = 0,
      signalStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      signalStarted = resolve;
    });
    const transport: typeof fetch = async (_input, init) => {
      calls++;
      signalStarted();
      return new Promise((_resolve, reject) =>
        init?.signal?.addEventListener(
          "abort",
          () => reject(new Error("interrupted")),
          { once: true },
        ),
      );
    };
    const model = {
      baseUrl: "http://127.0.0.1:9999/v1",
      model: "fixture",
      researchPricing: {
        inputMicrosPerMillion: 1_000_000,
        outputMicrosPerMillion: 1_000_000,
      },
    };
    let runtime = createRuntime(url, model, transport),
      app = createServer(runtime, { userId: "u", userToken: researchToken });
    try {
      const run = await prepareResearch(app, {
        maxDocuments: 6,
        maxIterations: 3,
        maxTokens: 10000,
        maxCostMicros: 10000,
      });
      const fiber = runtime.runFork(
        Effect.flatMap(InvestigationEngine, (engine) =>
          engine.execute("u", run.id, { useModel: true }),
        ),
      );
      await started;
      try {
        const duplicate = await researchCall(
          app,
          "/research/runs/" + run.id + "/investigate",
          { useModel: true },
        );
        assert.equal(duplicate.statusCode, 409);
      } finally {
        await Effect.runPromise(Fiber.interrupt(fiber));
      }
      await app.close();
      await runtime.dispose();
      runtime = createRuntime(url, model, transport);
      app = createServer(runtime, { userId: "u", userToken: researchToken });
      const result = await researchCall(
        app,
        "/research/runs/" + run.id + "/investigate",
        { useModel: true },
      );
      assert.equal(result.statusCode, 200, result.body);
      const inspection = Investigation.parse(result.json());
      assert.equal(calls, 1);
      assert.equal(inspection.brief?.planner, "fallback");
      assert.equal(inspection.run.status, "analyzing");
    } finally {
      await app.close();
      await runtime.dispose();
    }
  },
);

test("a newly excluded research opportunity is blocked before retrieving evidence", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    assert.equal(
      (
        await researchCall(app, "/events", {
          id: "exclude",
          type: "preference.declared",
          topicId: "consensus",
          value: "excluded",
          occurredAt: "2027-01-01T00:00:00Z",
        })
      ).statusCode,
      201,
    );
    const result = await researchCall(
      app,
      "/research/runs/" + run.id + "/investigate",
      {},
    );
    assert.equal(result.statusCode, 200, result.body);
    const blocked = Investigation.parse(result.json());
    assert.equal(blocked.run.status, "blocked");
    assert.deepEqual(blocked.results, []);
    assert.equal(blocked.run.usage.maxDocuments, 0);
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
