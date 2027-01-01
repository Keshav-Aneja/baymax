import type { DatabaseSync } from "node:sqlite";
import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { decodeDiscoveryRun, decodeFeedback } from "./orchestration.mappers.ts";
export function claimDiscoveryRun(db: DatabaseSync, run: DiscoveryRun): void {
  const row = db
    .prepare(
      "SELECT definition FROM knowledge_discovery_runs WHERE user_id=? AND mode=? AND status='running'",
    )
    .get(run.userId, run.mode);
  if (row) {
    const old = decodeDiscoveryRun.parse(row);
    if (Date.parse(run.startedAt) - Date.parse(old.startedAt) < 900_000)
      throw new OpportunityError({
        kind: "Conflict",
        message: "Discovery cycle already running",
      });
    finishDiscoveryRun(db, {
      ...old,
      status: "failed",
      finishedAt: run.startedAt,
      errors: [...old.errors, { stage: "orchestration", code: "interrupted" }],
    });
  }
  db.prepare(
    "INSERT INTO knowledge_discovery_runs(user_id,id,mode,status,started_at,definition) VALUES(?,?,?,?,?,?)",
  ).run(
    run.userId,
    run.id,
    run.mode,
    run.status,
    run.startedAt,
    JSON.stringify(run),
  );
}
export function finishDiscoveryRun(db: DatabaseSync, run: DiscoveryRun): void {
  const updated = db
    .prepare(
      "UPDATE knowledge_discovery_runs SET status=?,definition=? WHERE user_id=? AND id=? AND status='running'",
    )
    .run(run.status, JSON.stringify(run), run.userId, run.id);
  if (Number(updated.changes) !== 1)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Discovery run no longer active",
    });
}
export function discoveryRuns(
  db: DatabaseSync,
  userId: string,
): DiscoveryRun[] {
  return decodeDiscoveryRun
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_discovery_runs WHERE user_id=? ORDER BY started_at DESC,id LIMIT 100",
        )
        .all(userId),
    );
}
export function saveOpportunityFeedback(
  db: DatabaseSync,
  item: OpportunityFeedback,
): void {
  db.prepare(
    "INSERT INTO knowledge_opportunity_feedback(user_id,opportunity_id,definition) VALUES(?,?,?) ON CONFLICT(user_id,opportunity_id) DO UPDATE SET definition=excluded.definition",
  ).run(item.userId, item.opportunityId, JSON.stringify(item));
}
export function opportunityFeedback(
  db: DatabaseSync,
  userId: string,
): OpportunityFeedback[] {
  return decodeFeedback
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_opportunity_feedback WHERE user_id=? ORDER BY opportunity_id",
        )
        .all(userId),
    );
}
