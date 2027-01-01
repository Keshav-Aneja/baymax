import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import {
  userScope,
  canonicalUrl,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { documentIdentities } from "@baymax/knowledge-opportunity-engine/policies/discovery";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { decodeDocument, decodeDocuments } from "./row-codecs.ts";

const sourceIds = z.array(z.object({ id: z.string() }));
export function findIdentity(
  db: DatabaseSync,
  document: Document,
): Document | undefined {
  const hits = new Map<string, Document>();
  for (const identity of documentIdentities(document)) {
    const row = db
      .prepare(
        "SELECT d.definition FROM knowledge_identity i JOIN knowledge_documents d ON d.id=i.document_id WHERE i.scope=? AND i.identity=?",
      )
      .get(document.scope, identity);
    if (row) {
      const doc = decodeDocument.parse(row);
      hits.set(doc.id, doc);
    }
  }
  if (hits.size > 1)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Document identifiers conflict; existing records preserved",
    });
  return hits.values().next().value;
}
export function linkIdentities(db: DatabaseSync, document: Document): void {
  for (const identity of documentIdentities(document))
    db.prepare(
      "INSERT OR IGNORE INTO knowledge_identity(scope,identity,document_id) VALUES(?,?,?)",
    ).run(document.scope, identity, document.id);
}
export function fullText(
  db: DatabaseSync,
  userId: string,
  expression: string,
  limit: number,
): Document[] {
  if (!expression) return [];
  return decodeDocuments.parse(
    db
      .prepare(
        "SELECT d.definition FROM knowledge_fts f JOIN knowledge_documents d ON d.id=f.document_id WHERE knowledge_fts MATCH ? AND d.scope IN ('public',?) ORDER BY d.discovered_at DESC,d.id LIMIT ?",
      )
      .all(expression, userScope(userId), limit),
  );
}
export function provenance(
  db: DatabaseSync,
  userId: string,
  documentId: string,
): string[] {
  return sourceIds
    .parse(
      db
        .prepare(
          "SELECT s.id FROM knowledge_document_sources ds JOIN knowledge_sources s ON ds.source_id=s.id JOIN knowledge_documents d ON d.id=ds.document_id WHERE d.id=? AND d.scope IN ('public',?) AND s.scope IN ('public',?) ORDER BY s.id",
        )
        .all(documentId, userScope(userId), userScope(userId)),
    )
    .map((row) => row.id);
}
export function relatedDocuments(
  db: DatabaseSync,
  userId: string,
  document: Document,
): string[] {
  const ids = new Set<string>();
  for (const url of document.content.references) {
    const result = sourceIds.parse(
      db
        .prepare(
          "SELECT document_id AS id FROM knowledge_identity WHERE identity=? AND scope IN ('public',?)",
        )
        .all("url:" + canonicalUrl(url), userScope(userId)),
    );
    for (const entry of result) if (entry.id !== document.id) ids.add(entry.id);
  }
  return [...ids].sort();
}
