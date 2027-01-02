import type { EvidencePassage } from "@baymax/contracts/research-curation";
import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { PublicDocumentHttpClient } from "@baymax/clients/http";
import {
  AcquisitionResult,
  Document,
  Source,
  ExtractionArtifact,
  type SourceBlock,
} from "@baymax/contracts/knowledge-opportunities";
import {
  extractPassages,
  matchesOriginal,
} from "@baymax/research-curation-engine/policies/passages";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  bodySentences,
  htmlDocument,
  pdfDocument,
} from "../../support/acquisition/document.fixture.ts";
const owner = "synthetic-acquisition-owner-00000000",
  agent = "synthetic-acquisition-agent-00000000";
const quota = { authorized: true, dailyLimit: 10, monthlyLimit: 10 };
test("authorized full-text acquisition links private source versions and exact locators, defaults to deny, preserves source on failure", async (t) => {
  const database = await isolatedDatabase(t);
  let networkCalls = 0;
  const network = Layer.succeed(PublicDocumentHttpClient, {
    get: (input) => {
      networkCalls++;
      const url = input.url.toString();
      const response = url.endsWith(".pdf")
        ? {
            bytes: pdfDocument([
              [bodySentences[0], bodySentences[1]],
              [bodySentences[2]],
            ]),
            mediaType: "application/pdf",
          }
        : url.endsWith("/empty")
          ? {
              bytes: Buffer.from("<html><body>Cookie policy</body></html>"),
              mediaType: "text/html",
            }
          : { bytes: htmlDocument(bodySentences), mediaType: "text/html" };
      return Effect.succeed({ status: 200 as const, ...response });
    },
  });
  const disabledRuntime = createRuntime(
    database,
    undefined,
    undefined,
    undefined,
    {},
    undefined,
    "legacy",
    undefined,
    undefined,
    network,
  );
  const runtime = createRuntime(
    database,
    undefined,
    undefined,
    undefined,
    { acquisition: quota },
    undefined,
    "legacy",
    undefined,
    undefined,
    network,
  );
  const app = createServer(runtime, {
    userId: "owner",
    userToken: owner,
    agentToken: agent,
  });
  const disabled = createServer(disabledRuntime, {
    userId: "owner",
    userToken: owner,
  });
  const other = createServer(runtime, { userId: "other", userToken: owner });
  const api = (path: string, payload?: object, token = owner, server = app) =>
    server.inject({
      url: "/api/v1/knowledge" + path,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  async function lead(url: string) {
    const s = Source.parse(
      (
        await api("/sources", {
          kind: "manual",
          name: "Authorized metadata for " + url,
          access: "private",
        })
      ).json(),
    );
    const r = await api("/imports", {
      sourceId: s.id,
      document: {
        title: "Quarks and hadrons",
        canonicalUrl: url,
        type: "article",
        access: "private",
        discoveryOnly: true,
      },
    });
    assert.equal(r.statusCode, 201);
    const docs = Document.array().parse((await api("/documents")).json());
    const found = docs.find((d) => d.content.canonicalUrl === url);
    assert.ok(found);
    return found;
  }
  const payload = (doc: Document, format: "html" | "pdf" = "html") => ({
    documentId: doc.id,
    documentVersion: doc.version,
    url: doc.content.canonicalUrl,
    format,
    permission: { basis: "owner-authorized-private-use", attested: true },
    consent: true,
  });
  try {
    const html = await lead("https://fixture.invalid/article");
    assert.equal(
      (await api("/acquisition/execute", payload(html), agent)).statusCode,
      403,
    );
    assert.equal(
      (
        await api("/acquisition/execute", {
          ...payload(html),
          permission: {
            basis: "owner-authorized-private-use",
            attested: false,
          },
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await api("/acquisition/execute", {
          ...payload(html),
          url: "https://other.invalid/article",
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (await api("/acquisition/execute", payload(html), owner, other))
        .statusCode,
      409,
    );
    assert.equal(
      AcquisitionResult.parse(
        (
          await api("/acquisition/execute", payload(html), owner, disabled)
        ).json(),
      ).reason,
      "disabled",
    );
    assert.equal(networkCalls, 0);
    const result = AcquisitionResult.parse(
      (await api("/acquisition/execute", payload(html))).json(),
    );
    assert.equal(result.outcome, "acquired", JSON.stringify(result));
    const artifact: ExtractionArtifact | undefined = result.artifact;
    assert.ok(artifact);
    assert.equal(artifact.documentVersion, 2);
    const rich = Document.array()
      .parse((await api("/documents/" + html.id + "/versions")).json())
      .at(-1);
    assert.ok(rich);
    assert.equal(rich.version, 2);
    assert.equal(rich.content.discoveryOnly, undefined);
    assert.ok(rich.content.description?.includes(bodySentences[0]));
    assert.equal(artifact.contentHash, rich.contentHash);
    assert.equal(rich.content.extraction?.bodyDigest, artifact.bodyDigest);
    for (const span of artifact.spans) {
      const retained: SourceBlock | undefined = artifact.retainedBlocks.find(
        (b) => b.ordinal === span.ordinal,
      );
      assert.equal(
        retained?.text.slice(span.blockStart, span.blockEnd),
        rich.content.description?.slice(span.start, span.end),
      );
    }

    const passages = extractPassages([
      { document: rich, sourceIds: [rich.sourceId], score: 1 },
    ]);
    assert.ok(passages.length >= 2);
    const original: EvidencePassage | undefined = passages[0];
    assert.ok(original?.locator && matchesOriginal(original, rich));
    assert.equal(
      matchesOriginal(
        {
          ...original,
          locator: {
            ...original.locator,
            blockStart: original.locator.blockStart + 1,
          },
        },
        rich,
      ),
      false,
    );
    assert.ok(
      passages.every(
        (p) =>
          p.locator?.bodyDigest === artifact.bodyDigest &&
          p.text === rich.content.description?.slice(p.start, p.end),
      ),
    );
    assert.deepEqual(
      ExtractionArtifact.parse(
        (await api("/acquisition/artifacts/" + html.id + "/2")).json(),
      ),
      artifact,
    );
    assert.equal(
      (
        await api(
          "/acquisition/artifacts/" + html.id + "/2",
          undefined,
          owner,
          other,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (await api("/acquisition/execute", payload(html))).statusCode,
      409,
    );
    const forged = await api("/imports", {
      sourceId: rich.sourceId,
      document: { ...rich.content },
    });
    assert.equal(forged.statusCode, 400);
    await new Promise((r) => setTimeout(r, 1050));
    const pdf = await lead("https://fixture.invalid/article.pdf");
    const extracted = AcquisitionResult.parse(
      (await api("/acquisition/execute", payload(pdf, "pdf"))).json(),
    );
    assert.equal(extracted.outcome, "acquired", JSON.stringify(extracted));
    assert.deepEqual(
      [...new Set(extracted.artifact?.spans.map((s) => s.page))],
      [1, 2],
    );
    await new Promise((r) => setTimeout(r, 1050));
    const empty = await lead("https://fixture.invalid/empty");
    const bad = AcquisitionResult.parse(
      (await api("/acquisition/execute", payload(empty))).json(),
    );
    assert.equal(bad.outcome, "failed");
    assert.equal(
      Document.array().parse(
        (await api("/documents/" + empty.id + "/versions")).json(),
      ).length,
      1,
    );
    assert.equal(networkCalls, 3);
  } finally {
    await app.close();
    await other.close();
    await disabled.close();
    await runtime.dispose();
    await disabledRuntime.dispose();
  }
});
