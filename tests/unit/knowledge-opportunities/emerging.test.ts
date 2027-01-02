import assert from "node:assert/strict";
import test from "node:test";
import {
  projectKey,
  resourceUrl,
  clusterSignals,
} from "@baymax/knowledge-opportunity-engine/policies/emerging";
import type { EmergingSignal } from "@baymax/contracts/knowledge-opportunities";
test("engineering lineage canonicalizes the original repository but keeps distinct documentation pages", () => {
  assert.equal(
    resourceUrl("https://github.com/Example/CacheLab/?utm_source=post"),
    "https://github.com/example/cachelab",
  );
  assert.equal(
    projectKey("https://github.com/Example/CacheLab/blob/main/file.ts"),
    "github:example/cachelab",
  );
  assert.equal(
    resourceUrl("https://github.com/Example/CacheLab/blob/main/File.ts"),
    "https://github.com/example/cachelab/blob/main/File.ts",
  );
  assert.equal(projectKey("https://github.com/topics/ai"), undefined);
  assert.equal(
    resourceUrl("https://example.org/article?api_key=secret"),
    undefined,
  );
});
test("novelty counts distinct source resources, not reposts or engagement; insufficient history is explicit", () => {
  const origin: EmergingSignal = {
    provider: "github",
    sourceId: "1",
    title: "CacheLab",
    sourceUrl: "https://github.com/example/cachelab",
    targetUrl: "https://github.com/example/cachelab",
    projectKey: "github:example/cachelab",
    evidence: "discovery-only",
  };
  const firstSeenAt = "2026-12-10T00:00:00Z",
    lastSeenAt = "2027-01-01T00:00:00Z";
  const rows = [
    { signal: origin, firstSeenAt, lastSeenAt },
    {
      signal: {
        ...origin,
        provider: "bluesky" as const,
        sourceId: "2",
        sourceUrl: "https://bsky.app/profile/did:plc:a/post/1",
        engagement: { metric: "likes" as const, count: 99999 },
      },
      firstSeenAt: lastSeenAt,
      lastSeenAt,
    },
    {
      signal: {
        ...origin,
        sourceId: "3",
        targetUrl: "https://github.com/example/cachelab/blob/main/docs.md",
      },
      firstSeenAt: lastSeenAt,
      lastSeenAt,
    },
  ];
  const clusters = clusterSignals(rows, "2027-01-02T00:00:00Z");
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0]?.resources.length, 2);
  assert.equal(clusters[0]?.signalCount, 3);
  assert.equal(clusters[0]?.newResources7d, 1);
  assert.equal(clusters[0]?.priorResources7d, 0);
  assert.equal(clusters[0]?.trend, "emerging");
  const fresh = rows[2];
  assert.ok(fresh);
  assert.equal(
    clusterSignals([fresh], "2027-01-02T00:00:00Z")[0]?.trend,
    "insufficient-history",
  );
});
test("oversized public provider collections are rejected before traversing all elements", async () => {
  const schema =
    await import("../../../apps/backend/src/modules/knowledge-opportunities/providers/emerging/emerging.validators.ts");
  assert.equal(
    schema.hnFeedResponse.safeParse(Array(501).fill(1)).success,
    false,
  );
  assert.equal(
    schema.githubResponse.safeParse({ items: Array(31).fill({}) }).success,
    false,
  );
  assert.equal(
    schema.context7Response.safeParse({ codeSnippets: Array(101).fill({}) })
      .success,
    false,
  );
});
