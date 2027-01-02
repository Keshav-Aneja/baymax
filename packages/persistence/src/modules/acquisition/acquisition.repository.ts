import { ExtractionArtifact } from "@baymax/contracts/knowledge-opportunities";
import type { PgSession } from "../../postgres/database.service.ts";
import { z } from "zod";
const row = z.object({ definition: ExtractionArtifact });
export async function saveExtraction(
  db: PgSession,
  userId: string,
  artifact: ExtractionArtifact,
) {
  await db.execute(
    "INSERT INTO knowledge_extractions(user_id,document_id,document_version,execution_id,observed_at,definition) VALUES($1,$2,$3,$4,$5,$6)",
    [
      userId,
      artifact.documentId,
      artifact.documentVersion,
      artifact.executionId,
      artifact.observedAt,
      JSON.stringify(artifact),
    ],
  );
}
export async function extraction(
  db: PgSession,
  userId: string,
  id: string,
  version: number,
) {
  const result = await db.row(
    "SELECT definition FROM knowledge_extractions WHERE user_id=$1 AND document_id=$2 AND document_version=$3 ORDER BY observed_at,execution_id LIMIT 1",
    [userId, id, version],
  );
  return result ? row.parse(result).definition : undefined;
}
