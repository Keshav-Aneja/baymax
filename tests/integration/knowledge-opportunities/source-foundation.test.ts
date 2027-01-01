import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { PublicHttpClient, HttpClientError } from "@baymax/clients/http";
import {
  Document,
  IngestionRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

const token = "synthetic-layer2-test-user-0000000",
  agent = "synthetic-layer2-test-agent-000000";
const feed = (title: string) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>Fixture</title><item><title>${title}</title><link>https://example.org/story?utm_source=feed</link><guid>story</guid><description>Test metadata</description><pubDate>Fri, 01 Jan 2027 00:00:00 GMT</pubDate></item></channel></rss>`;
test("source registry, real API/SQLite sync, deduplication, versions, isolated imports and failure audit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-discovery-")),
    path = join(dir, "db.sqlite");
  let title = "Synthetic story",
    fail = false,
    calls = 0;
  const layer = Layer.succeed(PublicHttpClient, {
    get: () =>
      Effect.suspend(() => {
        calls++;
        return fail
          ? Effect.fail(
              new HttpClientError({ kind: "http-status", status: 503 }),
            )
          : Effect.succeed({
              status: 200 as const,
              body: feed(title),
              etag: "fixture",
            });
      }),
  });
  const runtime = createRuntime(path, undefined, undefined, layer),
    app = createServer(runtime, {
      userId: "a",
      userToken: token,
      agentToken: agent,
    });
  const api = (url: string, payload?: object, t = token) =>
    app.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + t },
      ...(payload ? { payload } : {}),
    });
  const otherRuntime = createRuntime(path, undefined, undefined, layer),
    other = createServer(otherRuntime, { userId: "b", userToken: token });
  const otherApi = (url: string) =>
    other.inject({
      url: "/api/v1/knowledge" + url,
      headers: { authorization: "Bearer " + token },
    });
  try {
    const input = {
      kind: "rss",
      name: "Public feed",
      endpoint: "https://example.org/feed",
      access: "public",
    };
    assert.equal((await api("/sources", input, agent)).statusCode, 403);
    const source = Source.parse((await api("/sources", input)).json());
    assert.equal(
      Source.parse((await api("/sources", input)).json()).id,
      source.id,
    );
    let run = IngestionRun.parse(
      (await api("/sources/" + source.id + "/sync", {})).json(),
    );
    assert.equal(run.inserted, 1);
    run = IngestionRun.parse(
      (await api("/sources/" + source.id + "/sync", {})).json(),
    );
    assert.equal(run.unchanged, 1);
    title = "Revised story";
    run = IngestionRun.parse(
      (await api("/sources/" + source.id + "/sync", {})).json(),
    );
    assert.equal(run.revised, 1);
    const docs = Document.array().parse((await api("/documents")).json());
    assert.equal(docs.length, 1);
    assert.equal(docs[0]?.version, 2);
    const id = docs[0]?.id;
    assert.ok(id);
    assert.equal(
      Document.array().parse(
        (await api("/documents/" + id + "/versions")).json(),
      ).length,
      2,
    );
    fail = true;
    assert.equal(
      (await api("/sources/" + source.id + "/sync", {})).statusCode,
      502,
    );
    assert.equal(calls, 4);
    const runs = IngestionRun.array().parse(
      (await api("/sources/" + source.id + "/runs")).json(),
    );
    assert.equal(runs.filter((r) => r.status === "failed").length, 1);
    const personal = Source.parse(
      (
        await api("/sources", {
          kind: "manual",
          name: "Private import",
          access: "private",
        })
      ).json(),
    );
    const imported = await api("/imports", {
      sourceId: personal.id,
      document: {
        title: "Private fixture",
        canonicalUrl: "https://example.org/private",
        type: "article",
        access: "public",
      },
    });
    assert.equal(imported.statusCode, 201);
    assert.equal(
      Document.array().parse((await api("/documents")).json()).length,
      2,
    );
    assert.equal(
      Document.array().parse((await otherApi("/documents")).json()).length,
      1,
    );
    assert.deepEqual(
      Source.array().parse((await otherApi("/sources")).json()),
      [],
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("scholarly providers ingest Crossref metadata and arXiv Atom; no X scraping connector", async () => {
  const layer = Layer.succeed(PublicHttpClient, {
    get: (input) =>
      Effect.succeed(
        input.url.hostname === "api.crossref.org"
          ? {
              status: 200 as const,
              body: JSON.stringify({
                message: {
                  items: [
                    {
                      DOI: "10.1234/synthetic",
                      title: ["Synthetic paper"],
                      author: [{ given: "A", family: "Researcher" }],
                      published: { "date-parts": [[2026, 12, 31]] },
                    },
                  ],
                },
              }),
            }
          : {
              status: 200 as const,
              body: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://arxiv.org/abs/1234.5678</id><title>Fixture preprint</title><link rel="alternate" href="https://arxiv.org/abs/1234.5678"/><summary>Metadata abstract</summary><published>2027-01-01T00:00:00Z</published><author><name>A. Writer</name></author></entry></feed>',
            },
      ),
  });
  const runtime = createRuntime(":memory:", undefined, undefined, layer),
    app = createServer(runtime, { userId: "test", userToken: token });
  const call = (url: string, payload?: object) =>
    app.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  try {
    for (const kind of ["crossref", "arxiv"]) {
      const source = Source.parse(
        (
          await call("/sources", {
            kind,
            name: kind,
            query: "agent evaluation",
            access: "public",
          })
        ).json(),
      );
      assert.equal(
        IngestionRun.parse(
          (await call("/sources/" + source.id + "/sync", {})).json(),
        ).inserted,
        1,
      );
    }
    const documents = Document.array().parse((await call("/documents")).json());
    assert.equal(documents.length, 2);
    assert.ok(documents.every((doc) => doc.content.type === "research_paper"));
    assert.ok(documents.some((doc) => doc.content.doi === "10.1234/synthetic"));
    assert.equal(
      (
        await call("/sources", {
          kind: "x",
          name: "X scrape",
          access: "public",
        })
      ).statusCode,
      400,
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
