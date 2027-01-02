import { EmbeddingVector } from "@baymax/contracts/knowledge-opportunities";
import type {
  ResearchMemoryEntry,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
import type { PgSession } from "../../postgres/database.service.ts";
import { memoryRow, freshnessRow } from "./memory.validators.ts";
export async function memoryEntries(
  db: PgSession,
  userId: string,
  query: string,
  limit: number,
  embedding?: EmbeddingVector,
) {
  if (embedding) {
    const vector = EmbeddingVector.parse(embedding);
    const rows = await db.rows(
      `SELECT m.definition FROM research_memory m JOIN knowledge_documents d ON d.id=m.document_id AND d.version=m.document_version JOIN knowledge_document_embeddings e ON e.document_id=m.document_id AND e.document_version=m.document_version WHERE m.scope IN ('public',$1) AND d.scope=m.scope AND m.status='active' AND m.review_after > now() AND e.model=$2 AND e.dimensions=$3 AND (e.embedding <=> $4::vector) <= 0.3 ORDER BY e.embedding <=> $4::vector,m.id LIMIT $5`,
      [
        "user:" + userId,
        vector.model,
        vector.values.length,
        JSON.stringify(vector.values),
        limit,
      ],
    );
    return memoryRow
      .array()
      .parse(rows)
      .map((row) => row.definition);
  }
  const terms =
    query
      .toLowerCase()
      .match(/[a-z0-9]{3,}/g)
      ?.slice(0, 16) ?? [];
  const tsquery = [...new Set(terms)].join(" | ");
  const rows = await db.rows(
    "SELECT definition FROM research_memory WHERE scope IN ('public',$1) AND ($2='' OR to_tsvector('simple',assertion) @@ to_tsquery('simple',$2)) ORDER BY CASE WHEN status='active' THEN 0 ELSE 1 END, review_after DESC,id,version DESC LIMIT $3",
    ["user:" + userId, tsquery, limit],
  );
  return memoryRow
    .array()
    .parse(rows)
    .map((row) => row.definition);
}
export async function saveMemoryEntry(
  db: PgSession,
  entry: ResearchMemoryEntry,
) {
  await db.execute(
    "INSERT INTO research_memory(scope,id,version,status,review_after,document_id,document_version,assertion,definition) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING",
    [
      entry.scope,
      entry.id,
      entry.version,
      entry.status,
      entry.reviewAfter,
      entry.passage.documentId,
      entry.passage.documentVersion,
      entry.assertion,
      JSON.stringify(entry),
    ],
  );
}
export async function updateMemoryEntry(
  db: PgSession,
  entry: ResearchMemoryEntry,
  expected: ResearchMemoryEntry["status"],
) {
  await db.execute(
    "UPDATE research_memory SET status=$4,definition=$5 WHERE scope=$1 AND id=$2 AND version=$3 AND status=$6",
    [
      entry.scope,
      entry.id,
      entry.version,
      entry.status,
      JSON.stringify(entry),
      expected,
    ],
  );
}
export async function savePackageFreshness(
  db: PgSession,
  userId: string,
  value: PackageFreshness,
) {
  await db.execute(
    "INSERT INTO research_package_freshness(user_id,package_id,version,definition) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,package_id,version) DO UPDATE SET definition=excluded.definition",
    [userId, value.packageId, value.version, JSON.stringify(value)],
  );
}
export async function packageFreshness(
  db: PgSession,
  userId: string,
  packageId: string,
) {
  const row = await db.row(
    "SELECT definition FROM research_package_freshness WHERE user_id=$1 AND package_id=$2 ORDER BY version DESC LIMIT 1",
    [userId, packageId],
  );
  return row ? freshnessRow.parse(row).definition : undefined;
}
