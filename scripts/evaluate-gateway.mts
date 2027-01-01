import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import {
  GatewaySearchInput,
  GatewaySearchResult,
  Document,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../apps/backend/src/server.ts";
import { createTestDatabase } from "../tests/support/persistence/database.lifecycle.ts";

// Public smoke queries only. No paid provider, credentials, or learner context.
// This is live acquisition validation, not an assertion of research quality.
assert.ok(
  process.argv.includes("--live"),
  "Explicit --live is required for external lookup",
);
const queries = [
  "B-tree indexing",
  "distributed consensus",
  "compiler optimization",
];
const database = await createTestDatabase();
const runtime = createRuntime(database.url);
const token = randomBytes(32).toString("hex");
const app = createServer(runtime, {
  userId: "gateway-live-smoke",
  userToken: token,
});
try {
  const results = [];
  for (const query of queries) {
    const response = await app.inject({
      url: "/api/v1/knowledge/research-gateway/search",
      method: "POST",
      headers: { authorization: "Bearer " + token },
      payload: GatewaySearchInput.parse({
        query,
        providers: ["crossref", "arxiv"],
        limit: 5,
        consent: true,
      }),
    });
    assert.equal(response.statusCode, 200);
    const result = GatewaySearchResult.parse(response.json());
    results.push({
      query,
      status: result.status,
      executions: result.executions.map(
        ({ provider, status, reason, resultCount, inserted }) => ({
          provider,
          status,
          reason,
          resultCount,
          inserted,
        }),
      ),
    });
    // Spacing respects the configured arXiv limit; a failed branch is never retried.
    if (query !== queries.at(-1))
      await new Promise((resolve) => setTimeout(resolve, 3100));
  }
  const response = await app.inject({
    url: "/api/v1/knowledge/documents",
    headers: { authorization: "Bearer " + token },
  });
  assert.equal(response.statusCode, 200);
  const docs = Document.array().parse(response.json());
  const report = {
    results,
    documentCount: docs.length,
    discoveryOnlyCount: docs.filter((doc) => doc.content.discoveryOnly).length,
    sourceAbstractCount: docs.filter(
      (doc) => !doc.content.discoveryOnly && doc.content.description,
    ).length,
  };
  await mkdir("data/research-evaluation", { recursive: true });
  await writeFile(
    "data/research-evaluation/gateway-live-smoke.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
  if (
    results.some((r) => r.executions.some((e) => e.status !== "succeeded")) ||
    docs.length === 0
  )
    process.exitCode = 1;
} finally {
  await app.close();
  await runtime.dispose();
  await database.close();
}
