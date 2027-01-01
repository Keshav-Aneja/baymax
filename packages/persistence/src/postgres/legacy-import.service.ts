import { DatabaseSync } from "node:sqlite";
import type { PostgresDatabase } from "./database.service.ts";
import { migratePostgres } from "./schema.migration.ts";
import { countRow } from "./legacy-import.validators.ts";
import { valuesFor } from "./legacy-import.mappers.ts";

// Explicit allowlist of source and destination columns. Generated search columns
// are rebuilt by PostgreSQL, not copied. Order respects legacy foreign keys.
const tables = [
  ["profile_versions", ["user_id", "version", "snapshot", "event_id"]],
  ["topics", ["id", "definition", "parent_id"]],
  ["topic_names", ["name", "topic_id"]],
  [
    "evidence",
    [
      "user_id",
      "id",
      "actor",
      "fingerprint",
      "event",
      "recorded_at",
      "outcome",
      "profile_version",
    ],
  ],
  ["assessment_questions", ["user_id", "id", "definition"]],
  ["knowledge_sources", ["id", "scope", "definition"]],
  ["knowledge_subscriptions", ["user_id", "source_id"]],
  [
    "knowledge_runs",
    ["id", "source_id", "user_id", "status", "started_at", "definition"],
  ],
  [
    "knowledge_documents",
    [
      "id",
      "scope",
      "canonical_url",
      "version",
      "content_hash",
      "discovered_at",
      "definition",
    ],
  ],
  ["knowledge_document_versions", ["document_id", "version", "definition"]],
  ["knowledge_document_sources", ["document_id", "source_id"]],
  ["knowledge_identity", ["scope", "identity", "document_id"]],
  ["knowledge_source_candidates", ["user_id", "id", "definition"]],
  [
    "knowledge_source_evaluations",
    ["user_id", "source_id", "topic", "evaluated_at", "definition"],
  ],
  ["knowledge_source_monitoring", ["user_id", "source_id", "status"]],
  [
    "knowledge_learning_plans",
    ["id", "user_id", "profile_version", "created_at", "definition"],
  ],
  [
    "knowledge_prerequisite",
    ["user_id", "target_id", "prerequisite_id", "definition"],
  ],
  [
    "knowledge_hypotheses",
    ["user_id", "id", "edition_date", "created_at", "definition"],
  ],
  [
    "knowledge_opportunity_bank",
    ["user_id", "id", "status", "updated_at", "definition"],
  ],
  [
    "knowledge_discovery_runs",
    ["user_id", "id", "mode", "status", "started_at", "definition"],
  ],
  [
    "knowledge_opportunity_feedback",
    ["user_id", "opportunity_id", "definition"],
  ],
] as const;

export async function importLegacySqlite(
  path: string,
  target: PostgresDatabase,
) {
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    source.exec("BEGIN");
    await migratePostgres(target);
    return await target.transaction(async (tx) => {
      // Prevent concurrent preference or corpus writes during offline import.
      await tx.execute("SELECT pg_advisory_xact_lock(642818731)");
      await tx.execute("SELECT pg_advisory_xact_lock(642818732)");
      for (const [table] of tables) {
        const { count } = countRow.parse(
          await tx.row("SELECT count(*) AS count FROM " + table),
        );
        if (count !== "0")
          throw new Error("Target database is not empty; refusing import");
      }
      const counts: Record<string, number> = {};
      for (const [table, columns] of tables) {
        // Insertion sequence is significant for legacy evidence and parent topics.
        const rows = source
          .prepare(
            "SELECT " +
              columns.join(",") +
              " FROM " +
              table +
              " ORDER BY rowid",
          )
          .iterate();
        const sql =
          "INSERT INTO " +
          table +
          "(" +
          columns.join(",") +
          ") VALUES(" +
          columns.map((_, index) => "$" + (index + 1)).join(",") +
          ")";
        let copied = 0;
        for (const row of rows) {
          await tx.execute(sql, valuesFor(table, row, columns));
          copied++;
        }
        const { count } = countRow.parse(
          await tx.row("SELECT count(*) AS count FROM " + table),
        );
        if (count !== String(copied))
          throw new Error("Import count mismatch: " + table);
        counts[table] = copied;
      }
      return counts;
    });
  } finally {
    source.close();
  }
}
