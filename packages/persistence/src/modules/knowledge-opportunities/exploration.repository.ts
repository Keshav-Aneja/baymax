import type { PgSession } from "../../postgres/database.service.ts";
import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";
import { decodeHypothesis } from "./exploration.mappers.ts";
import { sourceNameRows } from "./exploration.validators.ts";
export async function hypotheses(
  db: PgSession,
  userId: string,
): Promise<ExplorationHypothesis[]> {
  return decodeHypothesis
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_hypotheses WHERE user_id=$1 ORDER BY created_at DESC,id",
        [userId],
      ),
    );
}
export async function findHypothesis(
  db: PgSession,
  userId: string,
  id: string,
): Promise<ExplorationHypothesis | undefined> {
  const row = await db.row(
    "SELECT definition FROM knowledge_hypotheses WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return row ? decodeHypothesis.parse(row) : undefined;
}
export async function saveHypothesis(
  db: PgSession,
  item: ExplorationHypothesis,
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_hypotheses(user_id,id,edition_date,created_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
    [
      item.userId,
      item.id,
      item.editionDate,
      item.createdAt,
      JSON.stringify(item),
    ],
  );
}
export async function updateHypothesis(
  db: PgSession,
  item: ExplorationHypothesis,
): Promise<void> {
  await db.execute(
    "UPDATE knowledge_hypotheses SET definition=$1 WHERE user_id=$2 AND id=$3",
    [JSON.stringify(item), item.userId, item.id],
  );
}
export async function sourceNames(
  db: PgSession,
  userId: string,
  documentId: string,
): Promise<string[]> {
  return sourceNameRows
    .parse(
      await db.rows(
        "SELECT s.definition#>>'{definition,name}' AS name FROM knowledge_document_sources ds JOIN knowledge_sources s ON s.id=ds.source_id JOIN knowledge_documents d ON d.id=ds.document_id WHERE ds.document_id=$1 AND s.scope IN ('public',$2) AND d.scope IN ('public',$3)",
        [documentId, userScope(userId), userScope(userId)],
      ),
    )
    .map((row) => row.name);
}
