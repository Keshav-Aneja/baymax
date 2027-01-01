import type { DatabaseSync } from "node:sqlite";
import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";
import { decodeHypothesis } from "./exploration.mappers.ts";
import { sourceNameRows } from "./exploration.validators.ts";
export function hypotheses(
  db: DatabaseSync,
  userId: string,
): ExplorationHypothesis[] {
  return decodeHypothesis
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_hypotheses WHERE user_id=? ORDER BY created_at DESC,id",
        )
        .all(userId),
    );
}
export function findHypothesis(
  db: DatabaseSync,
  userId: string,
  id: string,
): ExplorationHypothesis | undefined {
  const row = db
    .prepare(
      "SELECT definition FROM knowledge_hypotheses WHERE user_id=? AND id=?",
    )
    .get(userId, id);
  return row ? decodeHypothesis.parse(row) : undefined;
}
export function saveHypothesis(
  db: DatabaseSync,
  item: ExplorationHypothesis,
): void {
  db.prepare(
    "INSERT OR IGNORE INTO knowledge_hypotheses(user_id,id,edition_date,created_at,definition) VALUES(?,?,?,?,?)",
  ).run(
    item.userId,
    item.id,
    item.editionDate,
    item.createdAt,
    JSON.stringify(item),
  );
}
export function updateHypothesis(
  db: DatabaseSync,
  item: ExplorationHypothesis,
): void {
  db.prepare(
    "UPDATE knowledge_hypotheses SET definition=? WHERE user_id=? AND id=?",
  ).run(JSON.stringify(item), item.userId, item.id);
}
export function sourceNames(
  db: DatabaseSync,
  userId: string,
  documentId: string,
): string[] {
  return sourceNameRows
    .parse(
      db
        .prepare(
          "SELECT json_extract(s.definition,'$.definition.name') AS name FROM knowledge_document_sources ds JOIN knowledge_sources s ON s.id=ds.source_id JOIN knowledge_documents d ON d.id=ds.document_id WHERE ds.document_id=? AND s.scope IN ('public',?) AND d.scope IN ('public',?)",
        )
        .all(documentId, userScope(userId), userScope(userId)),
    )
    .map((row) => row.name);
}
