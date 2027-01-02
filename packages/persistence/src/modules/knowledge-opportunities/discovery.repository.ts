import { normalizeDoi } from "@baymax/contracts/knowledge-opportunities";
import type { PgSession } from "../../postgres/database.service.ts";
import { z } from "zod";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import {
  userScope,
  canonicalUrl,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { documentIdentities } from "@baymax/knowledge-opportunity-engine/policies/discovery";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { decodeDocument, decodeDocuments } from "./row-codecs.ts";

// Cheap SQL prefilter only; source rights, quarantine and full extraction eligibility are rechecked by the application.
export const evidencePrefilter =
  "d.definition#>>'{content,discoveryOnly}' IS DISTINCT FROM 'true' AND NULLIF(btrim(d.definition#>>'{content,description}'), '') IS NOT NULL AND d.definition#>>'{content,access}' IS DISTINCT FROM 'restricted'";

const sourceIds = z.array(z.object({ id: z.string() }));
export async function findIdentity(
  db: PgSession,
  document: Document,
): Promise<Document | undefined> {
  const hits = new Map<string, Document>();
  for (const identity of documentIdentities(document)) {
    const row = await db.row(
      "SELECT d.definition FROM knowledge_identity i JOIN knowledge_documents d ON d.id=i.document_id WHERE i.scope=$1 AND i.identity=$2",
      [document.scope, identity],
    );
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
export async function linkIdentities(
  db: PgSession,
  document: Document,
): Promise<void> {
  for (const identity of documentIdentities(document))
    await db.execute(
      "INSERT INTO knowledge_identity(scope,identity,document_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [document.scope, identity, document.id],
    );
}
export async function fullText(
  db: PgSession,
  userId: string,
  expression: string,
  limit: number,
  evidenceOnly = false,
): Promise<Document[]> {
  if (!expression) return [];
  return decodeDocuments.parse(
    await db.rows(
      `SELECT d.definition FROM knowledge_documents d WHERE d.search_document @@ to_tsquery('simple',$1) AND d.scope IN ('public',$2) ${evidenceOnly ? "AND " + evidencePrefilter : ""} ORDER BY d.discovered_at DESC,d.id LIMIT $3`,
      [expression, userScope(userId), limit],
    ),
  );
}
// Gateway metadata is not evidence. The only GitHub exception is a version
// actually created by the authenticated pinned-document acquisition service;
// manual imports cannot use a gateway source or claim its own source ID.
export async function provenance(
  db: PgSession,
  userId: string,
  documentId: string,
): Promise<string[]> {
  return sourceIds
    .parse(
      await db.rows(
        `SELECT s.id FROM knowledge_document_sources ds JOIN knowledge_sources s ON ds.source_id=s.id JOIN knowledge_documents d ON d.id=ds.document_id
      WHERE d.id=$1 AND d.scope IN ('public',$2) AND s.scope IN ('public',$3)
      AND (d.definition#>>'{content,discoveryOnly}'='true'
        OR s.definition#>>'{definition,kind}' IS DISTINCT FROM 'gateway'
        OR s.definition#>>'{definition,provider}'='arxiv'
        OR (
          s.definition#>>'{definition,provider}'='github'
          AND s.id=d.definition->>'sourceId'
          AND d.scope=$2 AND s.scope=$3
          AND d.definition#>>'{content,access}'='private'
          AND d.definition#>>'{content,externalId}' ~ '^github-document-v1:[0-9a-f]{64}:[0-9a-f]{40}:(Apache-2[.]0|MIT|BSD-2-Clause|BSD-3-Clause|ISC):[0-9]+:[0-9]+(:raw:[0-9a-f]{64}:[0-9a-f]{64})?$'
          AND d.canonical_url ~ '^https://github[.]com/[^/]+/[^/]+/blob/[0-9a-f]{40}/'
        )
      ) ORDER BY s.id`,
        [documentId, userScope(userId), userScope(userId)],
      ),
    )
    .map((row) => row.id);
}
export async function relatedDocuments(
  db: PgSession,
  userId: string,
  document: Document,
): Promise<string[]> {
  const ids = new Set<string>();
  for (const url of document.content.references) {
    const result = sourceIds.parse(
      await db.rows(
        "SELECT document_id AS id FROM knowledge_identity WHERE identity=$1 AND scope IN ('public',$2)",
        ["url:" + canonicalUrl(url), userScope(userId)],
      ),
    );
    for (const entry of result) if (entry.id !== document.id) ids.add(entry.id);
  }
  const doi = normalizeDoi(
    document.content.doi ?? document.content.canonicalUrl,
  );
  if (doi) {
    const adjacent = sourceIds.parse(
      await db.rows(
        "SELECT DISTINCT i.document_id AS id FROM scholarly_citation_edges e JOIN knowledge_identity i ON i.identity='doi:'||CASE WHEN e.citing=$1 THEN e.cited ELSE e.citing END WHERE e.user_id=$2 AND (e.citing=$1 OR e.cited=$1) AND i.scope IN ('public',$3) ORDER BY i.document_id LIMIT 50",
        [doi, userId, userScope(userId)],
      ),
    );
    for (const entry of adjacent)
      if (entry.id !== document.id) ids.add(entry.id);
  }
  return [...ids].sort().slice(0, 50);
}
