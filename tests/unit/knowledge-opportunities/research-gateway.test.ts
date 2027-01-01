import test from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { HttpClient, httpClientLayer } from "@baymax/clients/http";
import {
  braveSearch,
  exaSearch,
  searxSearch,
} from "../../../apps/backend/src/modules/knowledge-opportunities/providers/research-gateway/search.client.ts";

const valid = {
  title: "Example result",
  url: "https://example.org/one",
  description: "Unverified snippet",
};
test("provider clients route requests to fixed endpoints and discard snippets", async () => {
  const requests: {
    url: string;
    headers: Headers;
    method: string | undefined;
    body: unknown;
  }[] = [];
  const transport: typeof fetch = async (input, init) => {
    const url = String(input);
    requests.push({
      url,
      headers: new Headers(init?.headers),
      method: init?.method,
      body: init?.body,
    });
    return Response.json(
      url.includes("brave")
        ? { web: { results: [valid] } }
        : { results: [valid] },
    );
  };
  const results = await Effect.runPromise(
    Effect.gen(function* () {
      const http = yield* HttpClient;
      return yield* Effect.all([
        braveSearch(http, "fixture", "two words", 3),
        exaSearch(http, "fixture", "two words", 3),
        searxSearch(
          http,
          "https://search.example.org/search",
          "approved",
          "two words",
          3,
        ),
      ]);
    }).pipe(Effect.provide(httpClientLayer(transport))),
  );
  assert.equal(new URL(requests[0]!.url).searchParams.get("q"), "two words");
  assert.equal(requests[0]!.headers.get("x-subscription-token"), "fixture");
  assert.deepEqual(JSON.parse(String(requests[1]!.body)), {
    query: "two words",
    type: "lite",
    numResults: 3,
  });
  assert.equal(requests[1]!.headers.get("x-api-key"), "fixture");
  assert.equal(
    new URL(requests[2]!.url).searchParams.get("engines"),
    "approved",
  );
  assert.ok(
    results.every(
      (result) =>
        result.length === 1 &&
        result[0]?.discoveryOnly &&
        result[0].description === undefined,
    ),
  );
});
test("malformed and oversized provider responses fail closed", async () => {
  for (const payload of [
    { bad: "schema" },
    { results: [{ ...valid, description: "x".repeat(1_000_100) }] },
  ]) {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const http = yield* HttpClient;
        return yield* Effect.either(exaSearch(http, "fixture", "topic", 1));
      }).pipe(
        Effect.provide(httpClientLayer(async () => Response.json(payload))),
      ),
    );
    assert.equal(result._tag, "Left");
    if (result._tag === "Left") assert.equal(result.left.kind, "invalid-data");
  }
});
