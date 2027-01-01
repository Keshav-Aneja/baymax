import type {
  ResearchCycle,
  RecordedResearchFeedback,
} from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { cycleRow, feedbackRow } from "./orchestration.validators.ts";
export async function cycle(db: PgSession, userId: string, id: string) {
  const row = await db.row(
    "SELECT definition FROM research_cycles WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return row ? cycleRow.parse(row).definition : undefined;
}
export async function cycles(db: PgSession, userId: string) {
  return cycleRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_cycles WHERE user_id=$1 ORDER BY updated_at DESC,id LIMIT 100",
        [userId],
      ),
    )
    .map((row) => row.definition);
}
export async function saveCycle(db: PgSession, value: ResearchCycle) {
  await db.execute(
    "INSERT INTO research_cycles(user_id,id,status,updated_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at,definition=excluded.definition",
    [
      value.userId,
      value.id,
      value.status,
      value.updatedAt,
      JSON.stringify(value),
    ],
  );
}
export async function claimCycleLease(
  db: PgSession,
  userId: string,
  cycleId: string,
  leaseId: string,
  at: string,
  expiresAt: string,
) {
  return (
    (await db.execute(
      "INSERT INTO research_cycle_leases(user_id,cycle_id,lease_id,expires_at) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET cycle_id=excluded.cycle_id,lease_id=excluded.lease_id,expires_at=excluded.expires_at WHERE research_cycle_leases.expires_at <= $5 OR (research_cycle_leases.cycle_id=$2 AND research_cycle_leases.lease_id=$3)",
      [userId, cycleId, leaseId, expiresAt, at],
    )) === 1
  );
}
export async function ownsCycleLease(
  db: PgSession,
  userId: string,
  cycleId: string,
  leaseId: string,
  at: string,
) {
  return !!(await db.row(
    "SELECT lease_id FROM research_cycle_leases WHERE user_id=$1 AND cycle_id=$2 AND lease_id=$3 AND expires_at>$4",
    [userId, cycleId, leaseId, at],
  ));
}
export async function releaseCycleLease(
  db: PgSession,
  userId: string,
  cycleId: string,
  leaseId: string,
) {
  await db.execute(
    "DELETE FROM research_cycle_leases WHERE user_id=$1 AND cycle_id=$2 AND lease_id=$3",
    [userId, cycleId, leaseId],
  );
}
export async function feedback(db: PgSession, userId: string) {
  return feedbackRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_feedback WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT 200",
        [userId],
      ),
    )
    .map((row) => row.definition);
}
export async function saveFeedback(
  db: PgSession,
  value: RecordedResearchFeedback,
) {
  await db.execute(
    "INSERT INTO research_feedback(user_id,id,run_id,created_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
    [
      value.userId,
      value.id,
      value.runId,
      value.createdAt,
      JSON.stringify(value),
    ],
  );
}
