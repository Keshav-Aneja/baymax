import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import { Orchestration } from "@baymax/knowledge-opportunity-engine/services";
import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer, Fiber } from "effect";
import { PublicHttpClient, HttpClientError } from "@baymax/clients/http";
import {
  DiscoveryRun,
  DiscoveryEvaluation,
  KnowledgeOpportunity,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-orchestration-owner-00000000";
const agent = "synthetic-orchestration-agent-00000000";
const at = "2027-01-01T00:00:00Z";
test("continuous monitoring isolates failure, skips future sources, and personalized retrieval qualifies private targeted evidence", async (t) => {
  const requests: string[] = [];
  const network = Layer.succeed(PublicHttpClient, {
    get: (input) =>
      Effect.suspend(() => {
        requests.push(input.url.toString());
        if (input.url.hostname === "bad.example")
          return Effect.fail(
            new HttpClientError({ kind: "http-status", status: 503 }),
          );
        if (input.url.hostname === "api.crossref.org")
          return Effect.succeed({
            status: 200 as const,
            body: JSON.stringify({
              message: {
                items: [
                  {
                    DOI: "10.1234/compaction",
                    title: ["Compaction research primer"],
                    author: [{ given: "A", family: "Researcher" }],
                    published: { "date-parts": [[2026, 12, 31]] },
                  },
                ],
              },
            }),
          });
        return Effect.succeed({
          status: 200 as const,
          body: '<rss version="2.0"><channel><title>Fixture</title><item><title>Consensus design</title><link>https://good.example/article</link><description>Public educational metadata</description></item></channel></rss>',
        });
      }),
  });
  const runtime = createRuntime(
    await isolatedDatabase(t),
    undefined,
    undefined,
    network,
  );
  const app = createServer(runtime, {
    userId: "a",
    userToken: token,
    agentToken: agent,
  });
  const call = (url: string, payload?: object, credential = token) =>
    app.inject({
      url: "/api/v1" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + credential },
      ...(payload ? { payload } : {}),
    });
  const base = "/knowledge/orchestration";
  try {
    for (const name of ["good", "bad"])
      assert.equal(
        (
          await call("/knowledge/sources", {
            kind: "rss",
            name,
            endpoint: "https://" + name + ".example/feed",
            access: "public",
          })
        ).statusCode,
        201,
      );
    assert.equal(
      (await call(base + "/run", { mode: "continuous" }, agent)).statusCode,
      403,
    );
    const monitored = DiscoveryRun.parse(
      (await call(base + "/run", { mode: "continuous", maxSources: 2 })).json(),
    );
    assert.equal(monitored.status, "partial");
    assert.equal(monitored.metrics.sourceFailures, 1);
    assert.equal(monitored.metrics.inserted, 1);
    assert.equal(monitored.metrics.sourcePolls, 2);
    const second = DiscoveryRun.parse(
      (await call(base + "/run", { mode: "continuous", maxSources: 2 })).json(),
    );
    assert.equal(second.metrics.sourcePolls, 0);
    for (const [id, label] of [
      ["consensus", "Consensus"],
      ["compaction", "Compaction"],
    ]) {
      assert.equal(
        (await call("/topics", { id, label, kind: "concept" })).statusCode,
        201,
      );
      assert.equal(
        (
          await call("/events", {
            id: "interest-" + id,
            type: "preference.declared",
            topicId: id,
            value: "interested",
            occurredAt: at,
          })
        ).statusCode,
        201,
      );
    }
    const local = DiscoveryRun.parse(
      (
        await call(base + "/run", {
          mode: "personalized",
          maxMinutes: 15,
          maxQueries: 5,
        })
      ).json(),
    );
    assert.equal(local.status, "succeeded");
    assert.equal(local.metrics.qualified, 1);
    assert.equal(local.metrics.externalQueries, 0);
    assert.equal(requests.length, 2);
    const targeted = DiscoveryRun.parse(
      (
        await call(base + "/run", {
          mode: "personalized",
          maxMinutes: 15,
          maxQueries: 5,
          maxExternalQueries: 1,
        })
      ).json(),
    );
    assert.equal(targeted.status, "succeeded");
    assert.equal(targeted.metrics.externalQueries, 1);
    assert.equal(targeted.metrics.qualified, 2);
    assert.ok(targeted.metrics.queries <= 5);
    assert.ok(
      targeted.metrics.plannedMinutes + targeted.metrics.explorationMinutes <=
        15,
    );
    assert.ok(requests[2]?.includes("Compaction"));
    assert.ok(!requests[2]?.includes("Understand"));
    const source = Source.array()
      .parse((await call("/knowledge/sources")).json())
      .find((s) => s.definition.kind === "crossref");
    assert.equal(source?.scope, "user:a");
    assert.equal(source?.status, "paused");
    const qualified = KnowledgeOpportunity.array().parse(
      (await call("/knowledge/opportunities/qualified")).json(),
    );
    assert.equal(qualified.length, 2);
    const selected = qualified[0]!;
    assert.equal(
      (
        await call("/knowledge/opportunities/transition", {
          id: selected.id,
          status: "selected",
          maxMinutes: 15,
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await call(base + "/feedback", {
          opportunityId: selected.id,
          rating: "useful",
        })
      ).statusCode,
      200,
    );
    const evaluation = DiscoveryEvaluation.parse(
      (await call(base + "/evaluation")).json(),
    );
    assert.equal(evaluation.feedbackCount, 1);
    assert.equal(evaluation.usefulCount, 1);
    assert.ok(evaluation.sourceYield.some((s) => s.useful === 1));
    assert.equal(
      DiscoveryRun.array().parse((await call(base + "/runs")).json()).length,
      4,
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
test("configured query advisor is opt-in and reuses the shared structured model client", async (t) => {
  let calls = 0;
  const transport: typeof fetch = async (_url, init) => {
    calls++;
    const body = JSON.parse(String(init?.body));
    const intentions = JSON.parse(body.messages[1].content);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                queries: [
                  {
                    intentId: intentions[0].id,
                    query: "Consensus verification",
                  },
                ],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const runtime = createRuntime(
      await isolatedDatabase(t),
      { baseUrl: "https://model.example/v1", model: "fixture" },
      transport,
    ),
    app = createServer(runtime, { userId: "model", userToken: token });
  const call = (url: string, payload: object) =>
    app.inject({
      url: "/api/v1" + url,
      method: "POST",
      headers: { authorization: "Bearer " + token },
      payload,
    });
  try {
    assert.equal(
      (
        await call("/topics", {
          id: "consensus",
          label: "Consensus",
          kind: "concept",
        })
      ).statusCode,
      201,
    );
    assert.equal(
      (
        await call("/events", {
          id: "interest",
          occurredAt: at,
          type: "preference.declared",
          topicId: "consensus",
          value: "interested",
        })
      ).statusCode,
      201,
    );
    const local = DiscoveryRun.parse(
      (
        await call("/knowledge/orchestration/run", {
          mode: "personalized",
          maxQueries: 3,
        })
      ).json(),
    );
    assert.equal(local.status, "succeeded");
    assert.equal(calls, 0);
    const advised = DiscoveryRun.parse(
      (
        await call("/knowledge/orchestration/run", {
          mode: "personalized",
          maxQueries: 3,
          useModel: true,
        })
      ).json(),
    );
    assert.equal(advised.status, "succeeded");
    assert.equal(calls, 1);
    assert.equal(advised.metrics.modelCalls, 1);
    assert.ok(advised.metrics.queries <= 3);
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test("interrupted discovery closes both persistent run claims", async (t) => {
  let notify = () => {};
  const started = new Promise<void>((resolve) => {
    notify = resolve;
  });
  const network = Layer.succeed(PublicHttpClient, {
    get: () => Effect.sync(notify).pipe(Effect.flatMap(() => Effect.never)),
  });
  const runtime = createRuntime(
    await isolatedDatabase(t),
    undefined,
    undefined,
    network,
  );
  const app = createServer(runtime, { userId: "cancel", userToken: token });
  const headers = { authorization: "Bearer " + token };
  try {
    const source = Source.parse(
      (
        await app.inject({
          url: "/api/v1/knowledge/sources",
          method: "POST",
          headers,
          payload: {
            kind: "rss",
            name: "Slow source",
            endpoint: "https://slow.example/feed",
            access: "private",
          },
        })
      ).json(),
    );
    const fiber = runtime.runFork(
      Effect.flatMap(Orchestration, (service) =>
        service.run("cancel", { mode: "continuous", maxSources: 1 }),
      ),
    );
    await started;
    await Effect.runPromise(Fiber.interrupt(fiber));
    const history = DiscoveryRun.array().parse(
      (
        await app.inject({
          url: "/api/v1/knowledge/orchestration/runs",
          headers,
        })
      ).json(),
    );
    assert.equal(history[0]?.status, "failed");
    assert.ok(history[0]?.errors.some((error) => error.code === "interrupted"));
    const ingestions = (
      await app.inject({
        url: "/api/v1/knowledge/sources/" + source.id + "/runs",
        headers,
      })
    ).json();
    assert.equal(ingestions[0]?.status, "failed");
    assert.equal(ingestions[0]?.error, "interrupted");
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
