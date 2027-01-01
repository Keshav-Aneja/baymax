import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Either } from "effect";
import {
  PublicHttpClient,
  publicHttpLayer,
  isPublicAddress,
} from "@baymax/clients/http";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";

const at = "2027-01-01T00:00:00.000Z";
test("canonical URLs and scope keep private imports separate", () => {
  const publicSource = defineSource(
    "a",
    {
      kind: "rss",
      name: "Feed",
      endpoint: "https://example.org/feed?utm_source=x",
      access: "public",
    },
    at,
  );
  const same = defineSource(
    "b",
    {
      kind: "rss",
      name: "Other label",
      endpoint: "https://example.org/feed",
      access: "public",
    },
    at,
  );
  assert.equal(publicSource.id, same.id);
  const item = {
    canonicalUrl: "https://example.org/article#heading",
    title: "Synthetic article",
    type: "article" as const,
    access: "public" as const,
    authors: [],
    references: [],
  };
  assert.equal(
    normalizeDocument("a", publicSource, item, at).id,
    normalizeDocument("b", publicSource, item, at).id,
  );
  const privateSource = defineSource(
    "a",
    { kind: "manual", name: "Personal", access: "private" },
    at,
  );
  const doc = normalizeDocument("a", privateSource, item, at);
  assert.equal(doc.scope, "user:a");
  assert.equal(doc.content.access, "private");
  assert.notEqual(
    doc.id,
    normalizeDocument(
      "b",
      defineSource(
        "b",
        { kind: "manual", name: "Personal", access: "private" },
        at,
      ),
      item,
      at,
    ).id,
  );
});
test("source input cannot access loopback or reserved IPs", async () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "169.254.1.1",
    "192.168.1.1",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
  ])
    assert.equal(isPublicAddress(address), false);
  assert.equal(isPublicAddress("8.8.8.8"), true);
  const result = await Effect.runPromise(
    Effect.either(
      Effect.flatMap(PublicHttpClient, (c) =>
        c.get({ url: new URL("https://127.0.0.1/") }),
      ).pipe(Effect.provide(publicHttpLayer())),
    ),
  );
  assert.ok(Either.isLeft(result));
  assert.equal(result.left.kind, "invalid-request");
});
