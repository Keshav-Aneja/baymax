import test from "node:test";
import assert from "node:assert/strict";
import {
  fulltextCases,
  runFullTextComparison,
} from "../../support/research-evaluation/fulltext.runner.ts";
for (const scenario of fulltextCases)
  test(
    "end-to-end full-text versus identical metadata-only lead: " + scenario.id,
    async (t) => {
      const rows = await runFullTextComparison(scenario);
      t.diagnostic(
        JSON.stringify({
          topic: scenario.topic,
          synthetic: true,
          rows: rows.map(({ claims: _, ...row }) => row),
        }),
      );
      assert.equal(rows[0]?.exactEssential, 0);
      assert.equal(rows[0]?.deliveredEssentials, 0);
      assert.equal(rows[1]?.exactEssential, 1);
      assert.ok((rows[1]?.deliveredEssentials ?? 0) >= 2);
    },
  );
