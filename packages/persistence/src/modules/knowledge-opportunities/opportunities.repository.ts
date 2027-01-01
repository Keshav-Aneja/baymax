import type { PgSession } from "../../postgres/database.service.ts";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import { decodeOpportunity } from "./opportunities.mappers.ts";
export async function opportunities(
  db: PgSession,
  userId: string,
): Promise<KnowledgeOpportunity[]> {
  return decodeOpportunity
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_opportunity_bank WHERE user_id=$1 ORDER BY updated_at DESC,id",
        [userId],
      ),
    );
}
export async function findOpportunity(
  db: PgSession,
  userId: string,
  id: string,
): Promise<KnowledgeOpportunity | undefined> {
  const row = await db.row(
    "SELECT definition FROM knowledge_opportunity_bank WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return row ? decodeOpportunity.parse(row) : undefined;
}
export async function saveOpportunity(
  db: PgSession,
  item: KnowledgeOpportunity,
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_opportunity_bank(user_id,id,status,updated_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at,definition=excluded.definition",
    [item.userId, item.id, item.status, item.updatedAt, JSON.stringify(item)],
  );
}
