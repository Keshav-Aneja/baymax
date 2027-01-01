import { InvestigatedVersion } from "@baymax/contracts/research-curation";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { PgSession } from "../../postgres/database.service.ts";

export async function investigatedVersions(
  db: PgSession,
  userId: string,
  runId: string,
) {
  return InvestigatedVersion.array().parse(
    await db.rows(
      'SELECT document_id AS "documentId", document_version AS "documentVersion" FROM research_investigated_versions WHERE user_id=$1 AND run_id=$2 ORDER BY document_id, document_version',
      [userId, runId],
    ),
  );
}

export async function recordInvestigatedVersion(
  db: PgSession,
  userId: string,
  runId: string,
  raw: InvestigatedVersion,
) {
  const version = InvestigatedVersion.parse(raw);
  // Only the current, scoped version can be charged. The row is checked within the guarded settlement transaction.
  const visible = await db.row(
    "SELECT id FROM knowledge_documents WHERE id=$1 AND version=$2 AND scope IN ('public',$3) FOR SHARE",
    [version.documentId, version.documentVersion, "user:" + userId],
  );
  if (!visible)
    throw new ResearchError({
      kind: "Conflict",
      message: "Investigated document version changed or is no longer visible",
    });
  return (
    (await db.execute(
      "INSERT INTO research_investigated_versions(user_id,run_id,document_id,document_version) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      [userId, runId, version.documentId, version.documentVersion],
    )) === 1
  );
}
