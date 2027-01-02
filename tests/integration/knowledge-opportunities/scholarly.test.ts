import { PostgresDatabase } from "@baymax/persistence/postgres";
import { Discovery } from "@baymax/knowledge-opportunity-engine/services";
import { Effect } from "effect";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { Source } from "@baymax/contracts/knowledge-opportunities";
import test from "node:test";
import assert from "node:assert/strict";
import {
  ScholarlyResponse,
  ScholarlyObservation,
  Document,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
const owner = "synthetic-scholarly-owner-000000000";
const agent = "synthetic-scholarly-agent-000000000";
const q = { authorized: true, dailyLimit: 20, monthlyLimit: 30 };
const paper = {
  id: "https://openalex.org/W123",
  doi: "https://doi.org/10.1234/a",
  title: "A verification method",
  publication_year: 2025,
  authorships: [
    {
      author: { id: "https://openalex.org/A123", display_name: "Test Author" },
    },
  ],
  referenced_works: ["https://openalex.org/W124"],
  related_works: ["https://openalex.org/W125"],
  is_retracted: false,
  abstract_inverted_index: { "not evidence": [0] },
};
test("scholarly gateway consent, bounded graph, canonical metadata, access candidates and sticky warnings", async (t) => {
  const database = await isolatedDatabase(t);
  const pg = new PostgresDatabase(database);
  t.after(() => pg.close());
  const calls: URL[] = [];
  let warning = true;
  const transport: typeof fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === "api.openalex.org")
      return Response.json(
        url.pathname === "/works" ? { results: [paper] } : paper,
      );
    if (url.hostname === "api.opencitations.net") {
      const decoded = decodeURIComponent(url.pathname);
      const doi = decoded.endsWith("10.1234/a") ? "10.1234/a" : "10.1234/b";
      const others = doi.endsWith("/a")
        ? ["10.1234/b", "10.1234/c", "10.1234/d"]
        : ["10.1234/a", "10.1234/e"];
      return Response.json(
        others.map((cited) => ({
          citing: "doi:" + doi + "; pmid:1",
          cited: "doi:" + cited,
        })),
      );
    }
    if (url.hostname === "api.unpaywall.org")
      return Response.json({
        doi: "10.1234/a",
        is_oa: true,
        oa_locations: [
          {
            url_for_pdf: "https://example.org/paper.pdf",
            url_for_landing_page: "https://example.org/paper",
            license: "cc-by",
            version: "publishedVersion",
          },
        ],
      });
    if (url.hostname === "api.crossref.org")
      return Response.json({
        message: {
          DOI: "10.1234/a",
          title: ["A verification method"],
          "updated-by": warning
            ? [
                {
                  type: "retraction",
                  source: "retraction-watch",
                  DOI: "10.1234/notice",
                },
              ]
            : [],
        },
      });
    throw new Error("Unexpected external request");
  };
  const config = {
    openalex: q,
    scholarlyCrossref: q,
    opencitations: q,
    unpaywall: { ...q, contactEmail: "operator@example.org" },
  };
  const runtime = createRuntime(
    database,
    undefined,
    transport,
    undefined,
    config,
  );
  const app = createServer(runtime, {
    userId: "a",
    userToken: owner,
    agentToken: agent,
  });
  const other = createServer(runtime, { userId: "b", userToken: owner });
  const api = (url: string, payload?: object, token = owner, server = app) =>
    server.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  const execute = async (payload: object) =>
    ScholarlyResponse.parse(
      (await api("/scholarly/execute", { ...payload, consent: true })).json(),
    );
  try {
    assert.equal(
      (
        await api(
          "/scholarly/execute",
          { kind: "discover", query: "verification", consent: true },
          agent,
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await api("/scholarly/execute", {
          kind: "discover",
          query: "verification",
          consent: false,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await api("/scholarly/execute", {
          kind: "access",
          doi: "https://evil.example/abc",
          consent: true,
        })
      ).statusCode,
      400,
    );
    assert.equal(calls.length, 0);
    const first = await execute({ kind: "discover", query: "verification" });
    assert.equal(first.status, "succeeded");
    const docs = Document.array().parse((await api("/documents")).json());
    assert.equal(docs.length, 1);
    assert.equal(docs[0]?.content.doi, "10.1234/a");
    assert.equal(docs[0]?.content.discoveryOnly, true);
    assert.equal(docs[0]?.content.description, undefined);
    const graph = await execute({
      kind: "citations",
      doi: "10.1234/a",
      maxNodes: 2,
      maxDepth: 3,
      maxCalls: 2,
    });
    assert.equal(graph.status, "succeeded");
    assert.equal(graph.truncated, true);
    assert.deepEqual(graph.discoveredNodes, ["10.1234/a", "10.1234/b"]);
    assert.equal(graph.executions.length, 2);
    assert.equal(graph.edges.length, 2);
    assert.ok(
      graph.observations.every(
        (o) => o.result.kind === "citations" && o.result.edges.length === 1,
      ),
    );
    const access = await execute({ kind: "access", doi: "10.1234/a" });
    assert.equal(access.status, "succeeded");
    assert.ok(
      access.observations[0]?.result.kind === "access" &&
        access.observations[0].result.record.locations.every(
          (l) => l.rights === "candidate-not-authorized-for-fetch",
        ),
    );
    assert.ok(calls.every((url) => url.hostname !== "example.org"));
    const source = Source.parse(
      (
        await api("/sources", {
          kind: "manual",
          name: "Authorized paper copy",
          access: "private",
        })
      ).json(),
    );
    const imported = await api("/imports", {
      sourceId: source.id,
      document: {
        title: "A verification method",
        doi: "10.1234/a",
        canonicalUrl: "https://doi.org/10.1234/a",
        description: "Authorized source text documenting verification methods.",
        type: "research_paper",
        access: "private",
      },
    });
    assert.equal(imported.statusCode, 201);
    const rich = Document.array()
      .parse((await api("/documents")).json())
      .find((d) => d.content.description);
    assert.ok(rich);
    const context = LearnerContext.parse(
      (
        await app.inject({
          url: "/api/v1/context",
          headers: { authorization: "Bearer " + owner },
        })
      ).json(),
    );
    const current = () =>
      runtime.runPromise(
        Effect.flatMap(Discovery, (d) =>
          d.allowedVersion("a", context, rich.id, rich.version),
        ),
      );
    assert.equal((await current())?.id, rich.id);
    const status = await execute({ kind: "status", doi: "10.1234/a" });
    assert.equal(status.status, "succeeded");
    const warnings = async () =>
      await pg.session.rows(
        "SELECT kind FROM scholarly_publication_warnings WHERE identity=$1",
        ["doi:10.1234/a"],
      );
    assert.deepEqual(await warnings(), [{ kind: "retracted" }]);
    assert.equal(await current(), undefined);
    warning = false;
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal(
      (await execute({ kind: "status", doi: "10.1234/a" })).status,
      "succeeded",
    );
    assert.deepEqual(await warnings(), [{ kind: "retracted" }]);
    assert.equal(await current(), undefined);
    assert.equal(
      ScholarlyObservation.array().parse(
        (await api("/scholarly/observations", undefined, owner, other)).json(),
      ).length,
      0,
    );
    assert.equal(
      ScholarlyObservation.array().parse(
        (await api("/scholarly/observations")).json(),
      ).length,
      6,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
  }
});

test("default deny, shared gateway quota, exact identity mismatch and alias deduplication", async (t) => {
  const database = await isolatedDatabase(t);
  let calls = 0;
  const transport: typeof fetch = async (input) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.hostname, "api.openalex.org");
    if (url.pathname === "/works")
      return Response.json({ results: [{ ...paper, doi: null }] });
    return Response.json(paper);
  };
  const disabled = createRuntime(database, undefined, transport);
  const enabled = createRuntime(database, undefined, transport, undefined, {
    openalex: { authorized: true, dailyLimit: 3, monthlyLimit: 3 },
  });
  const a = createServer(disabled, { userId: "a", userToken: owner });
  const b = createServer(enabled, { userId: "a", userToken: owner });
  const post = async (app: typeof a, path: string, payload: object) =>
    app.inject({
      url: "/api/v1/knowledge" + path,
      method: "POST",
      headers: { authorization: "Bearer " + owner },
      payload: { ...payload, consent: true },
    });
  const execute = async (path: string, payload: object) =>
    ScholarlyResponse.parse((await post(b, path, payload)).json());
  try {
    for (const input of [
      { kind: "discover", query: "verification" },
      { kind: "citations", doi: "10.1234/a" },
      { kind: "status", doi: "10.1234/a" },
      { kind: "access", doi: "10.1234/a" },
    ]) {
      assert.equal(
        ScholarlyResponse.parse(
          (await post(a, "/scholarly/execute", input)).json(),
        ).executions[0]?.reason,
        "disabled",
      );
    }
    assert.equal(calls, 0);
    const search = await post(b, "/research-gateway/search", {
      query: "verification",
      providers: ["openalex"],
    });
    assert.equal(search.statusCode, 200);
    assert.equal(calls, 1);
    await new Promise((r) => setTimeout(r, 1050));
    const resolved = await execute("/scholarly/execute", {
      kind: "resolve",
      provider: "openalex",
      identity: { openAlexId: "W123" },
    });
    assert.equal(resolved.status, "succeeded");
    assert.equal(resolved.executions[0]?.unchanged, 1);
    await new Promise((r) => setTimeout(r, 1050));
    const mismatch = await execute("/scholarly/execute", {
      kind: "resolve",
      provider: "openalex",
      identity: { doi: "10.1234/wrong" },
    });
    assert.equal(mismatch.executions[0]?.reason, "invalid-data");
    const quota = await execute("/scholarly/execute", {
      kind: "discover",
      query: "a",
    });
    assert.equal(quota.executions[0]?.reason, "quota");
    assert.equal(calls, 3);
    const docs = Document.array().parse(
      (
        await b.inject({
          url: "/api/v1/knowledge/documents",
          headers: { authorization: "Bearer " + owner },
        })
      ).json(),
    );
    assert.equal(docs.length, 1);
  } finally {
    await a.close();
    await b.close();
    await disabled.dispose();
    await enabled.dispose();
  }
});
