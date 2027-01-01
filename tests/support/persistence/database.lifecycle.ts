import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PostgresDatabase } from "@baymax/persistence/postgres";

export async function createTestDatabase() {
  const base = process.env.BAYMAX_TEST_DATABASE_URL;
  assert.ok(
    base,
    "BAYMAX_TEST_DATABASE_URL must name a disposable PostgreSQL + pgvector database",
  );
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const db = new PostgresDatabase(base);
  try {
    await db.transaction(async (tx) => {
      await tx.execute("SELECT pg_advisory_xact_lock(642818730)");
      await tx.execute(
        "CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public",
      );
      await tx.execute("CREATE SCHEMA " + schema);
    });
  } finally {
    await db.close();
  }
  const url = new URL(base);
  url.searchParams.set("options", "-c search_path=" + schema + ",public");
  return {
    url: url.toString(),
    async close() {
      const admin = new PostgresDatabase(base);
      try {
        await admin.session.execute("DROP SCHEMA " + schema + " CASCADE");
      } finally {
        await admin.close();
      }
    },
  };
}
