import type { PgSession } from "../../postgres/database.service.ts";
import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { decodeDiscoveryRun, decodeFeedback } from "./orchestration.mappers.ts";
export async function claimDiscoveryRun(
  db: PgSession,
  run: DiscoveryRun,
): Promise<void> {
  const row = await db.row(
    "SELECT definition FROM knowledge_discovery_runs WHERE user_id=$1 AND mode=$2 AND status='running'",
    [run.userId, run.mode],
  );
  if (row) {
    const old = decodeDiscoveryRun.parse(row);
    if (Date.parse(run.startedAt) - Date.parse(old.startedAt) < 900_000)
      throw new OpportunityError({
        kind: "Conflict",
        message: "Discovery cycle already running",
      });
    await finishDiscoveryRun(db, {
      ...old,
      status: "failed",
      finishedAt: run.startedAt,
      errors: [...old.errors, { stage: "orchestration", code: "interrupted" }],
    });
  }
  await db.execute(
    "INSERT INTO knowledge_discovery_runs(user_id,id,mode,status,started_at,definition) VALUES($1,$2,$3,$4,$5,$6)",
    [
      run.userId,
      run.id,
      run.mode,
      run.status,
      run.startedAt,
      JSON.stringify(run),
    ],
  );
}
export async function finishDiscoveryRun(
  db: PgSession,
  run: DiscoveryRun,
): Promise<void> {
  const updated = await db.execute(
    "UPDATE knowledge_discovery_runs SET status=$1,definition=$2 WHERE user_id=$3 AND id=$4 AND status='running'",
    [run.status, JSON.stringify(run), run.userId, run.id],
  );
  if (updated !== 1)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Discovery run no longer active",
    });
}
export async function discoveryRuns(
  db: PgSession,
  userId: string,
): Promise<DiscoveryRun[]> {
  return decodeDiscoveryRun
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_discovery_runs WHERE user_id=$1 ORDER BY started_at DESC,id LIMIT 100",
        [userId],
      ),
    );
}
export async function saveOpportunityFeedback(
  db: PgSession,
  item: OpportunityFeedback,
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_opportunity_feedback(user_id,opportunity_id,definition) VALUES($1,$2,$3) ON CONFLICT(user_id,opportunity_id) DO UPDATE SET definition=excluded.definition",
    [item.userId, item.opportunityId, JSON.stringify(item)],
  );
}
export async function opportunityFeedback(
  db: PgSession,
  userId: string,
): Promise<OpportunityFeedback[]> {
  return decodeFeedback
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_opportunity_feedback WHERE user_id=$1 ORDER BY opportunity_id",
        [userId],
      ),
    );
}
