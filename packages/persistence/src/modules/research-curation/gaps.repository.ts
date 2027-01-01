import type {
  GapReport,
  ResearchGap,
} from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { gapRow, reportRow } from "./gaps.validators.ts";
export async function gaps(db: PgSession, userId: string, runId: string) {
  return gapRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_gaps WHERE user_id=$1 AND run_id=$2 ORDER BY id",
        [userId, runId],
      ),
    )
    .map((row) => row.definition)
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}
export async function saveGap(db: PgSession, gap: ResearchGap) {
  await db.execute(
    "INSERT INTO research_gaps(user_id,run_id,id,status,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,run_id,id) DO UPDATE SET status=excluded.status,definition=excluded.definition",
    [gap.userId, gap.runId, gap.id, gap.status, JSON.stringify(gap)],
  );
  for (const passage of gap.followup?.passages ?? [])
    await db.execute(
      "INSERT INTO research_gap_documents(user_id,run_id,gap_id,document_id,document_version) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [
        gap.userId,
        gap.runId,
        gap.id,
        passage.documentId,
        passage.documentVersion,
      ],
    );
}
export async function gapReport(
  db: PgSession,
  userId: string,
  runId: string,
): Promise<GapReport | undefined> {
  const row = await db.row(
    "SELECT definition FROM research_gap_reports WHERE user_id=$1 AND run_id=$2 ORDER BY version DESC LIMIT 1",
    [userId, runId],
  );
  return row
    ? {
        ...reportRow.parse(row).definition,
        gaps: await gaps(db, userId, runId),
      }
    : undefined;
}
export async function saveGapReport(db: PgSession, report: GapReport) {
  const { gaps: items, ...metadata } = report;
  // The report commits only after every gap has its durable state.
  for (const item of items) await saveGap(db, item);
  await db.execute(
    "INSERT INTO research_gap_reports(user_id,run_id,version,definition) VALUES($1,$2,$3,$4)",
    [report.userId, report.runId, report.version, JSON.stringify(metadata)],
  );
}
