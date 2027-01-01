import assert from "node:assert/strict";
import test from "node:test";
import {
  Document,
  DiscoveryMatch,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { request } from "../../support/research-evaluation/benchmark.runner.ts";
import { learningReplay } from "../../support/research-evaluation/learning.replay.ts";
import { learningTrace } from "../../support/research-evaluation/learning.trace.ts";

test("pre-truncation trace is confined to the authenticated learner and runtime", async () => {
  const db = await createTestDatabase();
  const replay = learningReplay("trace", [], []);
  const trace = learningTrace();
  const independent = learningTrace();
  const token = "synthetic-benchmark-token-0000000000";
  const learnerRuntime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    trace.observe,
  );
  const otherRuntime = createRuntime(
    db.url,
    undefined,
    undefined,
    replay.layer,
    {},
    independent.observe,
  );
  const learner = createServer(learnerRuntime, {
    userId: "benchmark-learner",
    userToken: token,
  });
  const other = createServer(otherRuntime, {
    userId: "benchmark-other",
    userToken: token,
  });
  try {
    async function seed(app: typeof learner, name: string) {
      const source = Source.parse(
        await request(app, "/knowledge/sources", {
          kind: "manual",
          name,
          access: "private",
        }),
      );
      await request(app, "/knowledge/imports", {
        sourceId: source.id,
        document: {
          canonicalUrl: "https://" + name + ".invalid/trace",
          title: "Trace scope",
          description: "Trace scope is a synthetic concept.",
          type: "article",
          access: "private",
        },
      });
      const documents = Document.array().parse(
        await request(app, "/knowledge/documents"),
      );
      assert.equal(documents.length, 1);
      const doc = documents[0];
      assert.ok(doc);
      return doc;
    }
    const visible = await seed(learner, "visible");
    const hidden = await seed(other, "hidden");
    assert.notEqual(visible.id, hidden.id);
    const results = DiscoveryMatch.array().parse(
      await request(learner, "/knowledge/discovery/search", {
        query: "trace scope",
        limit: 1,
      }),
    );
    assert.deepEqual(
      results.map((r) => r.document.id),
      [visible.id],
    );
    const entries = trace.snapshot().flatMap((b) => b.entries);
    assert.ok(entries.some((e) => e.documentId === visible.id));
    assert.ok(entries.every((e) => e.documentId !== hidden.id));
    assert.deepEqual(independent.snapshot(), []);
    replay.assertConsumed();
  } finally {
    await Promise.all([learner.close(), other.close()]);
    await Promise.all([learnerRuntime.dispose(), otherRuntime.dispose()]);
    await db.close();
  }
});
