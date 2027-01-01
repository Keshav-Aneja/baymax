import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Effect, Layer } from "effect";
import { PublicHttpClient, HttpClientError } from "@baymax/clients/http";
import {
  Capture,
  Slot,
  type Provider,
  type Capture as CaptureType,
} from "./acquisition.validators.ts";
export const digest = (body: string) =>
  createHash("sha256").update(body).digest("hex");
const endpoint = (provider: Provider) =>
  provider === "arxiv"
    ? "https://export.arxiv.org/api/query"
    : "https://api.crossref.org/works";
const sort = (params: readonly [string, string][]) =>
  [...params].sort(
    ([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv),
  );
export function canonicalRequest(url: URL) {
  assert.equal(url.protocol, "https:");
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.equal(url.hash, "");
  const target = url.origin + url.pathname;
  assert.ok(
    [
      "https://api.crossref.org/works",
      "https://export.arxiv.org/api/query",
    ].includes(target),
  );
  return {
    method: "GET" as const,
    endpoint: target,
    params: sort([...url.searchParams.entries()]),
  };
}
export function approvedRequest(provider: Provider, query: string) {
  const url = new URL(endpoint(provider));
  if (provider === "arxiv") {
    url.searchParams.set(
      "search_query",
      'all:"' + query.replace(/["\\]/g, " ") + '"',
    );
    url.searchParams.set("start", "0");
    url.searchParams.set("max_results", "20");
  } else {
    url.searchParams.set("query.bibliographic", query);
    url.searchParams.set("rows", "20");
    url.searchParams.set("cursor", "*");
  }
  return canonicalRequest(url);
}
const key = (v: unknown) => JSON.stringify(v);
export type CaptureBody = { slot: Slot; body: string; status: 200 | 429 | 503 };
export function syntheticCapture(
  fixtureId: string,
  query: Slot["query"],
  provider: Provider,
  limit: number,
  body: string,
  status: CaptureBody["status"] = 200,
): CaptureBody {
  const capture = Capture.parse({
    fixtureId,
    publicQueryId: query.id,
    provider,
    syntaxVersion: "scholarly-literal-v1",
    normalizedRequest: approvedRequest(provider, query.text),
    requestedLimit: limit,
    captureAt: "2027-01-01T00:00:00Z",
    responseDigest: digest(body),
    rightsVersion: "synthetic-original-v1",
    permittedUses: ["offline-evaluation"],
    fixtureLocation: fixtureId,
  });
  return {
    slot: Slot.parse({ id: fixtureId, query, provider, limit, capture }),
    body,
    status,
  };
}
export function validateCapture(value: CaptureBody, at: string) {
  const slot = Slot.parse(value.slot),
    c: CaptureType = slot.capture;
  assert.equal(c.provider, slot.provider);
  assert.equal(c.publicQueryId, slot.query.id);
  assert.equal(c.requestedLimit, slot.limit);
  assert.deepEqual(
    c.normalizedRequest,
    approvedRequest(slot.provider, slot.query.text),
    "Manifest does not match approved public wording",
  );
  assert.ok(
    c.permittedUses.includes("offline-evaluation") &&
      c.rightsVersion === "synthetic-original-v1",
    "Capture rights not allowed",
  );
  assert.ok(
    Date.parse(c.captureAt) <= Date.parse(at) &&
      (!c.expiresAt || Date.parse(c.expiresAt) > Date.parse(at)),
    "Expired or future capture",
  );
  assert.equal(digest(value.body), c.responseDigest, "Capture digest mismatch");
  return slot;
}
export function acquisitionReplay(
  fixtures: readonly CaptureBody[],
  at: string,
) {
  const pending = new Map<string, CaptureBody>();
  for (const fixture of fixtures) {
    const slot = validateCapture(fixture, at),
      id = key(slot.capture.normalizedRequest);
    assert.ok(!pending.has(id), "Ambiguous duplicate replay request");
    pending.set(id, fixture);
  }
  const calls: string[] = [],
    failures: string[] = [];
  const layer = Layer.succeed(PublicHttpClient, {
    get: ({ url }) =>
      Effect.try({
        try: () => {
          const normalized = canonicalRequest(url),
            id = key(normalized);
          calls.push(id);
          const f = pending.get(id);
          if (!f) throw Error("Unexpected replay request; no live fallback");
          pending.delete(id);
          if (f.status !== 200)
            throw new HttpClientError({
              kind: "http-status",
              status: f.status,
            });
          return { status: 200 as const, body: f.body };
        },
        catch: (cause) => {
          if (cause instanceof HttpClientError) return cause;
          failures.push("unexpected-request");
          return new HttpClientError({ kind: "invalid-request" });
        },
      }),
  });
  return {
    layer,
    calls,
    assertConsumed() {
      assert.deepEqual(failures, []);
      assert.equal(pending.size, 0, "Unused required replay fixtures");
    },
  };
}
