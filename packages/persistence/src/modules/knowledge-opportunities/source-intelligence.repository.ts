import type { PgSession } from "../../postgres/database.service.ts";
import type {
  Document,
  SourceCandidate,
  SourceEvaluation,
  MonitoringDecision,
} from "@baymax/contracts/knowledge-opportunities";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";
import { decodeDocuments } from "./row-codecs.ts";
import {
  candidateRow,
  evaluationRow,
} from "./source-intelligence.validators.ts";

export async function candidates(
  db: PgSession,
  userId: string,
): Promise<SourceCandidate[]> {
  return candidateRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_source_candidates WHERE user_id=$1 ORDER BY id",
        [userId],
      ),
    );
}
export async function saveCandidate(
  db: PgSession,
  candidate: SourceCandidate,
): Promise<void> {
  const existing = await db.row(
    "SELECT definition FROM knowledge_source_candidates WHERE user_id=$1 AND id=$2",
    [candidate.userId, candidate.id],
  );
  if (!existing) {
    await db.execute(
      "INSERT INTO knowledge_source_candidates(user_id,id,definition) VALUES($1,$2,$3)",
      [candidate.userId, candidate.id, JSON.stringify(candidate)],
    );
    return;
  }
  const previous = candidateRow.parse(existing);
  const evidence = [...candidate.evidence, ...previous.evidence]
    .filter(
      (item, index, all) =>
        all.findIndex(
          (other) =>
            other.documentId === item.documentId &&
            other.reference === item.reference,
        ) === index,
    )
    .slice(0, 30);
  await updateCandidate(db, { ...previous, evidence });
}
export async function updateCandidate(
  db: PgSession,
  candidate: SourceCandidate,
): Promise<void> {
  await db.execute(
    "UPDATE knowledge_source_candidates SET definition=$1 WHERE user_id=$2 AND id=$3",
    [JSON.stringify(candidate), candidate.userId, candidate.id],
  );
}
export async function sourceDocuments(
  db: PgSession,
  userId: string,
  sourceId: string,
  limit: number,
): Promise<Document[]> {
  return decodeDocuments.parse(
    await db.rows(
      "SELECT d.definition FROM knowledge_documents d JOIN knowledge_document_sources ds ON ds.document_id=d.id JOIN knowledge_subscriptions s ON s.source_id=ds.source_id WHERE s.user_id=$1 AND ds.source_id=$2 AND d.scope IN ('public',$3) ORDER BY d.discovered_at DESC,d.id LIMIT $4",
      [userId, sourceId, userScope(userId), limit],
    ),
  );
}
export async function saveSourceEvaluation(
  db: PgSession,
  userId: string,
  evaluation: SourceEvaluation,
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_source_evaluations(user_id,source_id,topic,evaluated_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,source_id,topic,evaluated_at) DO UPDATE SET definition=excluded.definition",
    [
      userId,
      evaluation.sourceId,
      evaluation.topic,
      evaluation.evaluatedAt,
      JSON.stringify(evaluation),
    ],
  );
}
export async function sourceEvaluations(
  db: PgSession,
  userId: string,
): Promise<SourceEvaluation[]> {
  return evaluationRow
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_source_evaluations WHERE user_id=$1 ORDER BY evaluated_at DESC LIMIT 100",
        [userId],
      ),
    );
}
export async function setMonitoring(
  db: PgSession,
  userId: string,
  sourceId: string,
  status: MonitoringDecision["status"],
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_source_monitoring(user_id,source_id,status) VALUES($1,$2,$3) ON CONFLICT(user_id,source_id) DO UPDATE SET status=excluded.status",
    [userId, sourceId, status],
  );
}
