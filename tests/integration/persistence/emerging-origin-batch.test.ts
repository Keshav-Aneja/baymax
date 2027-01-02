import test from "node:test";
import assert from "node:assert/strict";
import {
  PostgresDatabase,
  migratePostgres,
  type PgSession,
} from "@baymax/persistence/postgres";
import { origins } from "../../../packages/persistence/src/modules/emerging/emerging.repository.ts";
import { z } from "zod";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  EmergingSignal,
  type EmergingOrigin,
} from "@baymax/contracts/knowledge-opportunities";
test("batch origins returns identical per-resource capped owner lineage in one query instead of N", async (t) => {
  const db = new PostgresDatabase(await isolatedDatabase(t));
  try {
    await migratePostgres(db);
    const urls = Array.from(
      { length: 50 },
      (_, i) => "https://example.org/project-" + i,
    );
    const at = "2027-01-02T00:00:00Z";
    for (const [i, url] of urls.entries()) {
      for (let n = 0; n < (i === 0 ? 12 : 1); n++) {
        const signal: EmergingSignal = {
          provider: "github",
          sourceId: "id-" + i + "-" + String(n).padStart(2, "0"),
          title: "Fixture",
          sourceUrl: url,
          targetUrl: url,
          projectKey: "github:fixture/project-" + i,
          evidence: "discovery-only",
        };
        await db.session.execute(
          "INSERT INTO emerging_signals(user_id,provider,source_id,target_url,first_seen_at,last_seen_at,definition) VALUES('owner',$1,$2,$3,$4,$4,$5)",
          [signal.provider, signal.sourceId, url, at, JSON.stringify(signal)],
        );
      }
    }
    const hidden: EmergingSignal = {
      provider: "github",
      sourceId: "other-id",
      title: "Other",
      sourceUrl: urls[0]!,
      targetUrl: urls[0]!,
      projectKey: "github:fixture/other",
      evidence: "discovery-only",
    };
    await db.session.execute(
      "INSERT INTO emerging_signals(user_id,provider,source_id,target_url,first_seen_at,last_seen_at,definition) VALUES('other',$1,$2,$3,$4,$4,$5)",
      [
        hidden.provider,
        hidden.sourceId,
        hidden.targetUrl,
        at,
        JSON.stringify(hidden),
      ],
    );
    let queries = 0;
    const counted: PgSession = {
      ...db.session,
      rows: (sql, values) => {
        queries++;
        return db.session.rows(sql, values);
      },
    };
    const baseline = new Map<string, EmergingOrigin[]>();
    for (const url of urls) {
      const rows = await counted.rows(
        "SELECT definition,first_seen_at FROM emerging_signals WHERE user_id=$1 AND target_url=$2 ORDER BY first_seen_at,provider,source_id LIMIT 10",
        ["owner", url],
      );
      baseline.set(
        url,
        rows.map((row) => {
          const s = z
            .object({ definition: EmergingSignal })
            .parse(row).definition;
          return {
            provider: s.provider,
            sourceId: s.sourceId,
            sourceUrl: s.sourceUrl,
            projectKey: s.projectKey,
            firstSeenAt: at.replace("Z", ".000Z"),
            evidence: "discovery-only" as const,
          };
        }),
      );
    }
    const baselineQueries = queries;
    queries = 0;
    const result = await origins(counted, "owner", urls);
    assert.deepEqual(result, baseline);
    assert.equal(result.get(urls[0]!)?.length, 10);
    assert.equal(baselineQueries, 50);
    assert.equal(queries, 1);
    console.log(
      "ORIGINS_BATCH " +
        JSON.stringify({
          resources: urls.length,
          baselineQueries,
          batchedQueries: queries,
          identical: true,
        }),
    );
    assert.deepEqual(await origins(counted, "unknown", urls), new Map());
    await assert.rejects(origins(counted, "owner", Array(101).fill(urls[0])));
  } finally {
    await db.close();
  }
});
