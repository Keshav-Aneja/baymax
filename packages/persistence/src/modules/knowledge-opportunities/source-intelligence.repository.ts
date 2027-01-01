import type { DatabaseSync } from "node:sqlite";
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

export function candidates(
  db: DatabaseSync,
  userId: string,
): SourceCandidate[] {
  return candidateRow
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_source_candidates WHERE user_id=? ORDER BY id",
        )
        .all(userId),
    );
}
export function saveCandidate(
  db: DatabaseSync,
  candidate: SourceCandidate,
): void {
  const existing = db
    .prepare(
      "SELECT definition FROM knowledge_source_candidates WHERE user_id=? AND id=?",
    )
    .get(candidate.userId, candidate.id);
  if (!existing) {
    db.prepare(
      "INSERT INTO knowledge_source_candidates(user_id,id,definition) VALUES(?,?,?)",
    ).run(candidate.userId, candidate.id, JSON.stringify(candidate));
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
  updateCandidate(db, { ...previous, evidence });
}
export function updateCandidate(
  db: DatabaseSync,
  candidate: SourceCandidate,
): void {
  db.prepare(
    "UPDATE knowledge_source_candidates SET definition=? WHERE user_id=? AND id=?",
  ).run(JSON.stringify(candidate), candidate.userId, candidate.id);
}
export function sourceDocuments(
  db: DatabaseSync,
  userId: string,
  sourceId: string,
  limit: number,
): Document[] {
  return decodeDocuments.parse(
    db
      .prepare(
        "SELECT d.definition FROM knowledge_documents d JOIN knowledge_document_sources ds ON ds.document_id=d.id JOIN knowledge_subscriptions s ON s.source_id=ds.source_id WHERE s.user_id=? AND ds.source_id=? AND d.scope IN ('public',?) ORDER BY d.discovered_at DESC,d.id LIMIT ?",
      )
      .all(userId, sourceId, userScope(userId), limit),
  );
}
export function saveSourceEvaluation(
  db: DatabaseSync,
  userId: string,
  evaluation: SourceEvaluation,
): void {
  db.prepare(
    "INSERT OR REPLACE INTO knowledge_source_evaluations(user_id,source_id,topic,evaluated_at,definition) VALUES(?,?,?,?,?)",
  ).run(
    userId,
    evaluation.sourceId,
    evaluation.topic,
    evaluation.evaluatedAt,
    JSON.stringify(evaluation),
  );
}
export function sourceEvaluations(
  db: DatabaseSync,
  userId: string,
): SourceEvaluation[] {
  return evaluationRow
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_source_evaluations WHERE user_id=? ORDER BY evaluated_at DESC LIMIT 100",
        )
        .all(userId),
    );
}
export function setMonitoring(
  db: DatabaseSync,
  userId: string,
  sourceId: string,
  status: MonitoringDecision["status"],
): void {
  db.prepare(
    "INSERT INTO knowledge_source_monitoring(user_id,source_id,status) VALUES(?,?,?) ON CONFLICT(user_id,source_id) DO UPDATE SET status=excluded.status",
  ).run(userId, sourceId, status);
}
