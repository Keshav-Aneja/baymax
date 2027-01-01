import type {
  ResearchBrief,
  QuestionResult,
} from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { briefRow, resultRow } from "./investigation.validators.ts";
export async function brief(db: PgSession, userId: string, runId: string) {
  const row = await db.row(
    "SELECT definition FROM research_briefs WHERE user_id=$1 AND run_id=$2",
    [userId, runId],
  );
  return row ? briefRow.parse(row).definition : undefined;
}
export async function saveBrief(db: PgSession, brief: ResearchBrief) {
  await db.execute(
    "INSERT INTO research_briefs(user_id,run_id,definition) VALUES($1,$2,$3) ON CONFLICT(user_id,run_id) DO NOTHING",
    [brief.userId, brief.runId, JSON.stringify(brief)],
  );
}
export async function questionResults(
  db: PgSession,
  userId: string,
  runId: string,
) {
  return resultRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_question_results WHERE user_id=$1 AND run_id=$2 ORDER BY question_id",
        [userId, runId],
      ),
    )
    .map((row) => row.definition);
}
export async function saveQuestionResult(
  db: PgSession,
  result: QuestionResult,
) {
  await db.execute(
    "INSERT INTO research_question_results(user_id,run_id,question_id,definition) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,run_id,question_id) DO UPDATE SET definition=excluded.definition",
    [result.userId, result.runId, result.questionId, JSON.stringify(result)],
  );
}
export async function claimLease(
  db: PgSession,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
  expiresAt: string,
) {
  return (
    (await db.execute(
      "INSERT INTO research_run_leases(user_id,run_id,lease_id,expires_at) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,run_id) DO UPDATE SET lease_id=excluded.lease_id,expires_at=excluded.expires_at WHERE research_run_leases.expires_at <= $5",
      [userId, runId, leaseId, expiresAt, at],
    )) === 1
  );
}
export async function ownsLease(
  db: PgSession,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  return (
    (await db.row(
      "SELECT lease_id FROM research_run_leases WHERE user_id=$1 AND run_id=$2 AND lease_id=$3 AND expires_at > $4",
      [userId, runId, leaseId, at],
    )) !== undefined
  );
}
export async function releaseLease(
  db: PgSession,
  userId: string,
  runId: string,
  leaseId: string,
) {
  await db.execute(
    "DELETE FROM research_run_leases WHERE user_id=$1 AND run_id=$2 AND lease_id=$3",
    [userId, runId, leaseId],
  );
}
