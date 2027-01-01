import type { DatabaseSync } from "node:sqlite";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import { decodeOpportunity } from "./opportunities.mappers.ts";
export function opportunities(
  db: DatabaseSync,
  userId: string,
): KnowledgeOpportunity[] {
  return decodeOpportunity
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_opportunity_bank WHERE user_id=? ORDER BY updated_at DESC,id",
        )
        .all(userId),
    );
}
export function findOpportunity(
  db: DatabaseSync,
  userId: string,
  id: string,
): KnowledgeOpportunity | undefined {
  const row = db
    .prepare(
      "SELECT definition FROM knowledge_opportunity_bank WHERE user_id=? AND id=?",
    )
    .get(userId, id);
  return row ? decodeOpportunity.parse(row) : undefined;
}
export function saveOpportunity(
  db: DatabaseSync,
  item: KnowledgeOpportunity,
): void {
  db.prepare(
    "INSERT INTO knowledge_opportunity_bank(user_id,id,status,updated_at,definition) VALUES(?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at,definition=excluded.definition",
  ).run(
    item.userId,
    item.id,
    item.status,
    item.updatedAt,
    JSON.stringify(item),
  );
}
