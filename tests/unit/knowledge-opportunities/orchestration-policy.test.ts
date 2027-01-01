import test from "node:test";
import assert from "node:assert/strict";
import { Source } from "@baymax/contracts/knowledge-opportunities";
import {
  dueSources,
  retrievalMetrics,
} from "@baymax/knowledge-opportunity-engine/policies/orchestration";
const at = "2027-01-01T00:00:00Z";
function feed(
  id: string,
  status: "active" | "paused" | "trial",
  nextSyncAt?: string,
) {
  return Source.parse({
    id,
    scope: "public",
    createdAt: at,
    status,
    definition: {
      kind: "rss",
      name: id,
      endpoint: "https://example.org/" + id,
      access: "public",
    },
    nextSyncAt,
  });
}
test("scheduling filters paused, future, and manual sources and enforces cap", () => {
  const fixtures = [
    feed("later", "active", "2027-01-02T00:00:00Z"),
    feed("paused", "paused"),
    feed("trial", "trial"),
    feed("active", "active"),
    Source.parse({
      id: "targeted",
      scope: "user:u",
      createdAt: at,
      status: "active",
      definition: {
        kind: "crossref",
        targeted: true,
        query: "Private query",
        name: "Targeted",
        access: "private",
      },
    }),
    Source.parse({
      id: "manual",
      scope: "public",
      createdAt: at,
      status: "active",
      definition: { kind: "manual", name: "Manual", access: "public" },
    }),
  ];
  assert.deepEqual(
    dueSources(fixtures, at, 1).map((s) => s.id),
    ["active"],
  );
  assert.deepEqual(
    dueSources(fixtures, at, 10).map((s) => s.id),
    ["active", "trial"],
  );
  assert.deepEqual(retrievalMetrics(["a", "b", "b"], ["a", "c"]), {
    precision: 0.5,
    recall: 0.5,
  });
});
