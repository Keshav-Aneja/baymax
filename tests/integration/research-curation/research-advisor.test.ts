import test from "node:test";
import assert from "node:assert/strict";
import { advisorCases } from "../../support/research-evaluation/advisor-cases.ts";
import { runAdvisorArm } from "../../support/research-evaluation/advisor.runner.ts";
import {
  compareAdvisor,
  type AdvisorRow,
} from "../../support/research-evaluation/advisor.metrics.ts";
test("real deterministic PG research pipeline: isolated bounded group and rank, placebo and missing-vector fallback", async () => {
  const c = advisorCases.find((c) => c.input.id === "cache-advice");
  assert.ok(c);
  const rows: AdvisorRow[] = [];
  for (const arm of [
    "baseline",
    "placebo",
    "group",
    "rank",
    "vector-fallback",
  ] as const)
    rows.push(await runAdvisorArm(c, arm));
  const pairs = compareAdvisor(rows);
  assert.ok(pairs.every((p) => p.lost.length === 0));
  for (const arm of ["placebo", "group", "rank"]) {
    const row = rows.find((r) => r.arm === arm);
    assert.ok(row);
    assert.equal(row.attempts, 1);
    assert.ok(row.reservedTokens > 0);
    assert.ok(row.reservedCostMicros > 0);
  }
  assert.ok(
    pairs
      .filter((p) => p.arm === "placebo" || p.arm === "vector-fallback")
      .every((p) => p.equal),
  );
  assert.ok(rows.every((r) => r.citations.valid === r.citations.total));
});
test("malformed advisor responses leave actual research unchanged in both treatments", async () => {
  const c = advisorCases.find((c) => c.input.id === "cache-advice");
  assert.ok(c);
  const baseline = await runAdvisorArm(c, "baseline");
  const group = await runAdvisorArm(c, "group", () => ({
    kind: "group",
    groups: [{ criterionIds: ["c1"] }],
  }));
  const rank = await runAdvisorArm(c, "rank", () => ({
    kind: "rank",
    items: [{ id: "p1", fit: "direct", level: "accessible" }],
  }));
  const pairs = compareAdvisor([baseline, group, rank]);
  assert.ok(pairs.every((p) => p.equal));
  assert.equal(group.outcome, "invalid");
  assert.equal(rank.outcome, "invalid");
  assert.equal(group.attempts, 1);
  assert.equal(rank.attempts, 1);
});

test("preexisting synthetic pgvector rankings fuse only current scoped model/dimension-matched documents", async () => {
  const { createTestDatabase } =
    await import("../../support/persistence/database.lifecycle.ts");
  const { createRuntime } =
    await import("../../../apps/backend/src/bootstrap/runtime.ts");
  const { createServer } = await import("../../../apps/backend/src/server.ts");
  const { request } =
    await import("../../support/research-evaluation/benchmark.runner.ts");
  const { Source, Document } =
    await import("@baymax/contracts/knowledge-opportunities");
  const { DocumentEmbeddings, PostgresDatabase } =
    await import("@baymax/persistence/postgres");
  const { reciprocalRankFusion } =
    await import("@baymax/research-curation-engine/policies/advice");
  const database = await createTestDatabase(),
    runtime = createRuntime(database.url),
    app = createServer(runtime, {
      userId: "benchmark-learner",
      userToken: "synthetic-benchmark-token-0000000000",
    }),
    store = new PostgresDatabase(database.url);
  const call = (path: string, body?: object) => request(app, path, body);
  try {
    const source = Source.parse(
      await call("/knowledge/sources", {
        kind: "manual",
        name: "Authorized synthetic vectors",
        access: "private",
      }),
    );
    const ingest = (id: string, text: string) =>
      call("/knowledge/imports", {
        sourceId: source.id,
        document: {
          canonicalUrl: "https://fixture.invalid/" + id,
          title: "Cache " + id,
          description: text,
          type: "article",
          access: "private",
        },
      });
    await ingest("lexical", "Cache memory and lookup.");
    await ingest("semantic", "Cache capacity constrains concurrent requests.");
    const docs = Document.array().parse(await call("/knowledge/documents"));
    const a = docs.find((d) => d.content.canonicalUrl.endsWith("/lexical")),
      b = docs.find((d) => d.content.canonicalUrl.endsWith("/semantic"));
    assert.ok(a && b);
    const embeddings = new DocumentEmbeddings(store.session);
    assert.ok(
      await embeddings.save(
        "benchmark-learner",
        a.id,
        a.version,
        "other-model",
        [1, 0, 0],
      ),
    );
    assert.ok(
      await embeddings.save(
        "benchmark-learner",
        b.id,
        b.version,
        "fixture-v1",
        [1, 0, 0],
      ),
    );
    const lexical = [
      { key: a.id, version: a.version },
      { key: b.id, version: b.version },
    ];
    const hits = await embeddings.nearest(
      "benchmark-learner",
      "fixture-v1",
      [1, 0, 0],
      8,
    );
    assert.equal(hits.length, 1);
    const vectors = hits.map((hit, i) => ({
      key: hit.documentId,
      version: hit.documentVersion,
      model: "fixture-v1",
      dimensions: 3,
      rank: i + 1,
    }));
    assert.deepEqual(reciprocalRankFusion(lexical, vectors, "fixture-v1", 3), [
      b.id,
      a.id,
    ]);
    assert.deepEqual(
      await embeddings.nearest("benchmark-learner", "fixture-v1", [1, 0], 8),
      [],
    );
    await ingest("semantic", "Revised cache data.");
    assert.deepEqual(
      await embeddings.nearest("benchmark-learner", "fixture-v1", [1, 0, 0], 8),
      [],
    );
  } finally {
    await app.close();
    await runtime.dispose();
    await store.close();
    await database.close();
  }
});
