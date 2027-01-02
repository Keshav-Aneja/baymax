import {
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
  canonicalUrl: string,
) {
  return z
    .array(
      z.object({ definition: EmergingSignal, first_seen_at: z.coerce.date() }),
    )
    .parse(
      await db.rows(
        "SELECT definition,first_seen_at FROM emerging_signals WHERE user_id=$1 AND target_url=$2 ORDER BY first_seen_at,provider,source_id LIMIT 10",
        [userId, canonicalUrl],
      ),
    )
    .map((r) => ({
      provider: r.definition.provider,
      sourceId: r.definition.sourceId,
      sourceUrl: r.definition.sourceUrl,
      projectKey: r.definition.projectKey,
      firstSeenAt: r.first_seen_at.toISOString(),
      evidence: "discovery-only" as const,
    }));
}
