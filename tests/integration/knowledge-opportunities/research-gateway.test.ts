import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";
import {
  Document,
  DiscoveryRun,
  GatewayCapability,
  GatewaySearchResult,
  Source,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";

const owner = "synthetic-gateway-owner-00000000000";
const agent = "synthetic-gateway-agent-00000000000";
const config = {
  exa: {
    apiKey: "synthetic-exa-key",
    authorized: true,
    dailyLimit: 1,
    monthlyLimit: 1,
  },
  brave: {
    apiKey: "synthetic-brave-key",
    authorized: false,
    dailyLimit: 10,
    monthlyLimit: 10,
  },
  searxng: {
    endpoint: "https://search.example.org/search",
    engines: "approved",
    authorized: true,
    dailyLimit: 1,
    monthlyLimit: 1,
  },
};
const response = {
  results: [
    {
      url: "https://example.org/research?utm_source=search",
      title: "Synthetic verification title",
      text: "This must never enter the evidence corpus.",
    },
    { url: "https://example.org/research", title: "Duplicate title" },
    { url: "https://127.0.0.1/private", title: "Unsafe" },
  ],
};
const network = Layer.succeed(PublicHttpClient, {
  get: (input) =>
    Effect.succeed(
      input.url.hostname === "api.crossref.org"
        ? {
            status: 200 as const,
            body: JSON.stringify({
              message: {
                items: [
                  { DOI: "10.1234/test", title: ["Synthetic test method"] },
                ],
              },
            }),
          }
        : {
            status: 200 as const,
            body: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://arxiv.org/abs/1234.5678</id><title>Fixture preprint</title><link rel="alternate" href="https://arxiv.org/abs/1234.5678"/><summary>Source supplied abstract.</summary><published>2027-01-01T00:00:00Z</published><author><name>A. Writer</name></author></entry></feed>',
          },
    ),
});

test("gateway enforces owner consent, free-only activation, provider isolation, normalization, private corpus, durable quotas and provenance", async (t) => {
  const database = await isolatedDatabase(t);
  const calls: { url: string; body: unknown }[] = [];
  const transport: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, body: init?.body });
    return url.includes("exa.ai")
      ? Response.json(response)
      : new Response("", { status: 429 });
  };
  const runtime = createRuntime(
    database,
    undefined,
    transport,
    network,
    config,
  );
  const otherRuntime = createRuntime(
    database,
    undefined,
    transport,
    network,
    config,
  );
  const app = createServer(runtime, {
    userId: "a",
    userToken: owner,
    agentToken: agent,
  });
  const other = createServer(otherRuntime, { userId: "b", userToken: owner });
  const api = (url: string, payload?: object, token = owner, server = app) =>
    server.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  const query = {
    query: "Synthetic verification",
    providers: ["exa", "brave", "searxng"],
    limit: 10,
    consent: true,
  };
  try {
    const capabilities = GatewayCapability.array().parse(
      (await api("/research-gateway/capabilities")).json(),
    );
    assert.equal(
      capabilities.find((p) => p.provider === "brave")?.enabled,
      false,
    );
    assert.equal(
      (await api("/research-gateway/search", query, agent)).statusCode,
      403,
    );
    assert.equal(
      (await api("/research-gateway/search", { ...query, consent: false }))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await api("/research-gateway/search", {
          ...query,
          providers: ["exa", "exa"],
        })
      ).statusCode,
      400,
    );
    assert.equal(calls.length, 0);
    const result = GatewaySearchResult.parse(
      (await api("/research-gateway/search", query)).json(),
    );
    assert.equal(result.status, "partial");
    assert.equal(
      result.executions.find((r) => r.provider === "brave")?.reason,
      "disabled",
    );
    assert.equal(
      result.executions.find((r) => r.provider === "searxng")?.reason,
      "provider-rate-limit",
    );
    assert.equal(
      result.executions.find((r) => r.provider === "exa")?.inserted,
      1,
    );
    assert.equal(calls.length, 2);
    assert.ok(
      calls.some((c) =>
        String(c.body).includes('"query":"Synthetic verification"'),
      ),
    );
    assert.ok(calls.every((c) => !c.url.includes("synthetic-exa-key")));
    const docs = Document.array().parse((await api("/documents")).json());
    assert.equal(docs.length, 1);
    assert.equal(docs[0]?.content.canonicalUrl, "https://example.org/research");
    assert.equal(docs[0]?.content.description, undefined);
    assert.equal(docs[0]?.content.discoveryOnly, true);
    assert.deepEqual(
      extractPassages(
        docs.map((document) => ({
          document,
          sourceIds: [document.sourceId],
          score: 1,
        })),
      ),
      [],
    );
    const sources = Source.array().parse((await api("/sources")).json());
    assert.equal(sources[0]?.definition.kind, "gateway");
    assert.equal(
      (
        await api("/sources", {
          kind: "gateway",
          name: "forged",
          provider: "exa",
          access: "private",
        })
      ).statusCode,
      400,
    );
    assert.equal(
      Document.array().parse(
        (await api("/documents", undefined, owner, other)).json(),
      ).length,
      0,
    );
    const again = GatewaySearchResult.parse(
      (await api("/research-gateway/search", query, owner, other)).json(),
    );
    assert.equal(again.status, "deferred");
    assert.equal(
      again.executions.find((r) => r.provider === "exa")?.reason,
      "quota",
    );
    assert.equal(calls.length, 2);
    const history = ToolExecution.array().parse(
      (await api("/research-gateway/executions")).json(),
    );
    assert.equal(history.length, 3);
    assert.equal(history.filter((r) => r.reserved).length, 2);
    assert.ok(!JSON.stringify(history).includes("Synthetic verification"));
    assert.equal(
      ToolExecution.array().parse(
        (
          await api("/research-gateway/executions", undefined, owner, other)
        ).json(),
      ).length,
      3,
    );
    assert.equal(
      (await api("/research-gateway/executions", undefined, agent)).statusCode,
      403,
    );
    const scholarly = GatewaySearchResult.parse(
      (
        await api("/research-gateway/search", {
          query: "fixture paper",
          providers: ["crossref", "arxiv"],
          consent: true,
        })
      ).json(),
    );
    assert.equal(scholarly.status, "succeeded");
    const all = Document.array().parse((await api("/documents")).json());
    assert.equal(all.length, 3);
    assert.equal(all.find((d) => d.content.doi)?.content.discoveryOnly, true);
    const passages = extractPassages(
      all.map((document) => ({
        document,
        sourceIds: [document.sourceId],
        score: 1,
      })),
    );
    assert.ok(passages.some((p) => p.text === "Source supplied abstract."));
    assert.ok(!passages.some((p) => p.text.includes("Synthetic verification")));
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});

test("concurrent provider reservations share global cap and sparse references do not overwrite rich documents", async (t) => {
  const database = await isolatedDatabase(t);
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return Response.json(response);
  };
  const runtime = createRuntime(
    database,
    undefined,
    transport,
    network,
    config,
  );
  const otherRuntime = createRuntime(
    database,
    undefined,
    transport,
    network,
    config,
  );
  const app = createServer(runtime, { userId: "a", userToken: owner });
  const other = createServer(otherRuntime, { userId: "a", userToken: owner });
  function api(server: typeof app, url: string, payload?: object) {
    return server.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + owner },
      ...(payload ? { payload } : {}),
    });
  }
  try {
    const source = Source.parse(
      (
        await api(app, "/sources", {
          kind: "manual",
          name: "Original source",
          access: "private",
        })
      ).json(),
    );
    await api(app, "/imports", {
      sourceId: source.id,
      document: {
        canonicalUrl: "https://example.org/research",
        title: "Original research",
        description: "Actual source material.",
        type: "article",
        access: "private",
      },
    });
    const request = { query: "test", providers: ["exa"], consent: true };
    const results = (
      await Promise.all([
        api(app, "/research-gateway/search", request),
        api(other, "/research-gateway/search", request),
      ])
    ).map((r) => GatewaySearchResult.parse(r.json()));
    assert.equal(calls, 1);
    assert.deepEqual(results.map((r) => r.status).sort(), [
      "deferred",
      "succeeded",
    ]);
    const docs = Document.array().parse((await api(app, "/documents")).json());
    assert.equal(docs.length, 1);
    assert.equal(docs[0]?.version, 1);
    assert.equal(docs[0]?.content.description, "Actual source material.");
    const found = (
      await api(app, "/discovery/search", {
        query: "Original research",
        limit: 5,
      })
    ).json();
    assert.equal(found[0]?.sourceIds.length, 1);
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});

test("explicit personalized discovery uses gateway from cold corpus without leaking learner context", async (t) => {
  const database = await isolatedDatabase(t);
  const calls: string[] = [];
  const transport: typeof fetch = async (input, init) => {
    calls.push(String(init?.body));
    assert.equal(String(input), "https://api.exa.ai/search");
    return Response.json({
      results: [
        {
          title: "Consensus replication primer",
          url: "https://example.org/consensus",
        },
      ],
    });
  };
  const runtime = createRuntime(
    database,
    undefined,
    transport,
    network,
    config,
  );
  const app = createServer(runtime, { userId: "a", userToken: owner });
  const api = (url: string, payload?: object) =>
    app.inject({
      url: "/api/v1" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + owner },
      ...(payload ? { payload } : {}),
    });
  try {
    assert.equal(
      (
        await api("/topics", {
          id: "consensus",
          label: "Consensus",
          kind: "concept",
        })
      ).statusCode,
      201,
    );
    assert.equal(
      (
        await api("/events", {
          id: "interest-consensus",
          type: "preference.declared",
          topicId: "consensus",
          value: "interested",
          occurredAt: "2027-01-01T00:00:00Z",
        })
      ).statusCode,
      201,
    );
    const base = "/knowledge/orchestration/run";
    const local = DiscoveryRun.parse(
      (
        await api(base, { mode: "personalized", maxMinutes: 15, maxQueries: 5 })
      ).json(),
    );
    assert.equal(local.metrics.externalQueries, 0);
    assert.equal(calls.length, 0);
    const run = DiscoveryRun.parse(
      (
        await api(base, {
          mode: "personalized",
          maxMinutes: 15,
          maxQueries: 5,
          maxExternalQueries: 1,
          externalProviders: ["exa"],
        })
      ).json(),
    );
    assert.equal(run.status, "succeeded");
    assert.equal(run.metrics.externalQueries, 1);
    assert.ok(run.toolExecutionIds?.length === 1);
    assert.equal(run.metrics.inserted, 1);
    assert.deepEqual(
      calls.map((body) => JSON.parse(body)),
      [{ query: "Consensus", type: "lite", numResults: 10 }],
    );
    assert.equal(
      Document.array().parse((await api("/knowledge/documents")).json()).length,
      1,
    );
    const monitored = DiscoveryRun.parse(
      (await api(base, { mode: "continuous", maxSources: 10 })).json(),
    );
    assert.equal(monitored.metrics.sourcePolls, 0);
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
