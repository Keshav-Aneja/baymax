import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Document,
  DiscoveryMatch,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-discovery-token-000000000";
test("indexed discovery, exact DOI and provenance, private scope and sanitized query", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-index-")),
    path = join(dir, "db.sqlite");
  const runtime = createRuntime(path),
    app = createServer(runtime, { userId: "a", userToken: token });
  const otherRuntime = createRuntime(path),
    other = createServer(otherRuntime, { userId: "b", userToken: token });
  const call = (url: string, payload?: object) =>
    app.inject({
      url: "/api/v1/knowledge" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  try {
    const source = Source.parse(
      (
        await call("/sources", {
          kind: "manual",
          name: "Paper collection",
          access: "public",
        })
      ).json(),
    );
    const second = Source.parse(
      (
        await call("/sources", {
          kind: "manual",
          name: "Second source",
          access: "public",
        })
      ).json(),
    );
    const entry = {
      title: "Distributed consensus primer",
      canonicalUrl: "https://example.org/consensus",
      doi: "10.1234/ABC",
      type: "research_paper",
      access: "public",
    };
    const first = await call("/imports", {
      sourceId: source.id,
      document: entry,
    });
    const later = await call("/imports", {
      sourceId: second.id,
      document: {
        ...entry,
        canonicalUrl: "https://doi.org/10.1234/abc",
        doi: "10.1234/abc",
      },
    });
    assert.equal(first.json().documentId, later.json().documentId);
    const privateSource = Source.parse(
      (
        await call("/sources", {
          kind: "manual",
          name: "Private required",
          access: "private",
        })
      ).json(),
    );
    await call("/imports", {
      sourceId: privateSource.id,
      document: {
        title: "Private consensus fixture",
        canonicalUrl: "https://example.org/private",
        type: "article",
        access: "private",
      },
    });
    assert.equal(
      Document.array().parse((await call("/documents")).json()).length,
      2,
    );
    const matches = DiscoveryMatch.array().parse(
      (await call("/discovery/search", { query: 'consensus " OR *' })).json(),
    );
    assert.equal(matches.length, 2);
    assert.equal(
      matches.find((m) => m.document.scope === "public")?.sourceIds.length,
      2,
    );
    const response = await other.inject({
      url: "/api/v1/knowledge/discovery/search",
      method: "POST",
      headers: { authorization: "Bearer " + token },
      payload: { query: "consensus" },
    });
    const visible = DiscoveryMatch.array().parse(response.json());
    assert.equal(visible.length, 1);
    assert.equal(visible[0]?.document.scope, "public");
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
