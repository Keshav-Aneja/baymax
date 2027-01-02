import {
  type EmergingOrigin,
  EmergingObservation,
  EmergingSignal,
} from "@baymax/contracts/knowledge-opportunities";
import type { PgSession } from "../../postgres/database.service.ts";
import { z } from "zod";
export async function saveObservation(
  db: PgSession,
  userId: string,
  observation: EmergingObservation,
) {
  await db.execute(
    "INSERT INTO emerging_observations(user_id,execution_id,observed_at,definition) VALUES($1,$2,$3,$4)",
    [
      userId,
      observation.executionId,
      observation.observedAt,
      JSON.stringify(observation),
    ],
  );
  if (observation.result.kind === "signals")
    for (const signal of observation.result.signals) {
      await db.execute(
        "INSERT INTO emerging_signals(user_id,provider,source_id,target_url,first_seen_at,last_seen_at,definition) VALUES($1,$2,$3,$4,$5,$5,$6) ON CONFLICT(user_id,provider,source_id,target_url) DO UPDATE SET last_seen_at=EXCLUDED.last_seen_at,definition=EXCLUDED.definition WHERE emerging_signals.last_seen_at<=EXCLUDED.last_seen_at",
        [
          userId,
          signal.provider,
          signal.sourceId,
          signal.targetUrl,
          observation.observedAt,
          JSON.stringify(signal),
        ],
      );
    }
}
export async function observations(
  db: PgSession,
  userId: string,
  limit: number,
) {
  return z
    .array(z.object({ definition: EmergingObservation }))
    .parse(
      await db.rows(
        "SELECT definition FROM emerging_observations WHERE user_id=$1 ORDER BY observed_at DESC,execution_id LIMIT $2",
        [userId, limit],
      ),
    )
    .map((r) => r.definition);
}
export async function signals(db: PgSession, userId: string, limit: number) {
  return z
    .array(
      z.object({
        definition: EmergingSignal,
        first_seen_at: z.coerce.date(),
        last_seen_at: z.coerce.date(),
      }),
    )
    .parse(
      await db.rows(
        "SELECT definition,first_seen_at,last_seen_at FROM emerging_signals WHERE user_id=$1 ORDER BY last_seen_at DESC,provider,source_id LIMIT $2",
        [userId, limit],
      ),
    )
    .map((r) => ({
      signal: r.definition,
      firstSeenAt: r.first_seen_at.toISOString(),
      lastSeenAt: r.last_seen_at.toISOString(),
    }));
}

export async function origins(
  db: PgSession,
  userId: string,
  canonicalUrls: readonly string[],
) {
  const result = new Map<string, EmergingOrigin[]>();
  if (canonicalUrls.length > 100) throw Error("Origins batch exceeds limit");
  const urls = [...new Set(canonicalUrls)];
  if (!urls.length) return result;
  const rows = z
    .array(
      z.object({
        target_url: z.string(),
        definition: EmergingSignal,
        first_seen_at: z.coerce.date(),
      }),
    )
    .parse(
      await db.rows(
        `
 SELECT wanted.url AS target_url,signal.definition,signal.first_seen_at
 FROM (SELECT DISTINCT jsonb_array_elements_text($2::jsonb) AS url) wanted
 CROSS JOIN LATERAL (
  SELECT definition,first_seen_at,provider,source_id FROM emerging_signals
  WHERE user_id=$1 AND target_url=wanted.url
  ORDER BY first_seen_at,provider,source_id LIMIT 10
 ) signal
 ORDER BY target_url,signal.first_seen_at,signal.provider,signal.source_id`,
        [userId, JSON.stringify(urls)],
      ),
    );
  for (const row of rows) {
    const list = result.get(row.target_url) ?? [];
    list.push({
      provider: row.definition.provider,
      sourceId: row.definition.sourceId,
      sourceUrl: row.definition.sourceUrl,
      projectKey: row.definition.projectKey,
      firstSeenAt: row.first_seen_at.toISOString(),
      evidence: "discovery-only",
    });
    result.set(row.target_url, list);
  }
  return result;
}
