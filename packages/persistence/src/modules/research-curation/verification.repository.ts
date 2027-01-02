import type {
  PairVerification,
  VerificationMode,
  VerificationReport,
} from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { verificationRow, verifiedPairRow } from "./verification.validators.ts";
export async function verificationReport(
  db: PgSession,
  userId: string,
  runId: string,
  mode?: VerificationMode,
) {
  const row = await db.row(
    "SELECT definition FROM research_verification_reports WHERE user_id=$1 AND run_id=$2 AND ($3::text IS NULL OR mode=$3) ORDER BY checked_at DESC,mode LIMIT 1",
    [userId, runId, mode ?? null],
  );
  return row ? verificationRow.parse(row).definition : undefined;
}
export async function claimVerification(
  db: PgSession,
  report: VerificationReport,
) {
  return (
    (await db.execute(
      "INSERT INTO research_verification_reports(user_id,run_id,mode,checked_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,run_id,mode) DO UPDATE SET checked_at=excluded.checked_at,definition=excluded.definition WHERE research_verification_reports.definition->>'status' <> 'in-progress' AND (research_verification_reports.definition->'metrics'->>'modelCalls')::integer = 0 AND research_verification_reports.checked_at <= excluded.checked_at",
      [
        report.userId,
        report.runId,
        report.mode,
        report.checkedAt,
        JSON.stringify(report),
      ],
    )) === 1
  );
}
export async function saveVerification(
  db: PgSession,
  report: VerificationReport,
) {
  const count = await db.execute(
    "INSERT INTO research_verification_reports(user_id,run_id,mode,checked_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,run_id,mode) DO UPDATE SET checked_at=excluded.checked_at,definition=excluded.definition WHERE research_verification_reports.checked_at <= excluded.checked_at AND (research_verification_reports.definition->'metrics'->>'modelCalls')::integer <= (excluded.definition->'metrics'->>'modelCalls')::integer AND (research_verification_reports.definition->>'status' <> 'in-progress' OR (research_verification_reports.checked_at = excluded.checked_at OR research_verification_reports.checked_at <= excluded.checked_at - interval '120 seconds') AND research_verification_reports.definition->'metrics'->>'chargedTokens' = excluded.definition->'metrics'->>'chargedTokens' AND research_verification_reports.definition->'metrics'->>'chargedCostMicros' = excluded.definition->'metrics'->>'chargedCostMicros')",
    [
      report.userId,
      report.runId,
      report.mode,
      report.checkedAt,
      JSON.stringify(report),
    ],
  );
  if (count !== 1) throw Error("Verification reservation changed");
}
export async function verificationPairs(
  db: PgSession,
  userId: string,
  fingerprints: readonly string[],
) {
  if (!fingerprints.length) return [];
  if (fingerprints.length > 60)
    throw Error("Verification cache lookup exceeds budget");
  return verifiedPairRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM research_verification_pairs WHERE user_id=$1 AND fingerprint IN (SELECT jsonb_array_elements_text($2::jsonb))",
        [userId, JSON.stringify(fingerprints)],
      ),
    )
    .map((r) => r.definition);
}
export async function saveVerificationPairs(
  db: PgSession,
  userId: string,
  pairs: readonly PairVerification[],
) {
  if (pairs.length > 60) throw Error("Verification cache write exceeds budget");
  for (const p of pairs)
    await db.execute(
      "INSERT INTO research_verification_pairs(user_id,fingerprint,document_id,document_version,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [
        userId,
        p.fingerprint,
        p.documentId,
        p.documentVersion,
        JSON.stringify(p),
      ],
    );
}
