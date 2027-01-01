import { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { test } from "node:test";
import {
  DocumentEmbeddings,
  migratePostgres,
  PostgresDatabase,
} from "@baymax/persistence/postgres";

const databaseUrl = process.env.BAYMAX_TEST_DATABASE_URL;

test(
  "real PostgreSQL schema, rollback, full text and pgvector version/scope isolation",
  {
    skip:
      databaseUrl === undefined
        ? "Set BAYMAX_TEST_DATABASE_URL to a dedicated local PostgreSQL + pgvector instance"
        : false,
  },
  async () => {
    assert.ok(databaseUrl);
    const admin = new PostgresDatabase(databaseUrl);
    const schema = "test_" + randomUUID().replaceAll("-", "");
    const url = new URL(databaseUrl);
    url.searchParams.set("options", "-c search_path=" + schema + ",public");
    const db = new PostgresDatabase(url.toString());

    try {
      await admin.session.execute("CREATE SCHEMA " + schema);
      await admin.session.execute(
        "CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public",
      );
      await Promise.all([migratePostgres(db), migratePostgres(db)]);
      assert.deepEqual(
        await db.session.rows(
          "SELECT version FROM baymax_schema_migrations ORDER BY version",
        ),
        Array.from({ length: 13 }, (_, index) => ({ version: index + 1 })),
      );
      const seed = async (
        id: string,
        scope: string,
        title: string,
        version = 1,
      ) => {
        const at = "2027-01-01T00:00:00.000Z";
        const user = scope.startsWith("user:") ? scope.slice(5) : "alice";
        const source = defineSource(
          user,
          {
            kind: "manual",
            name: "fixture",
            access: scope === "public" ? "public" : "private",
          },
          at,
        );
        const document = normalizeDocument(
          user,
          source,
          DocumentInput.parse({
            title,
            canonicalUrl: "https://example.com/" + id,
            description: "database indexing",
            type: "article",
            access: scope === "public" ? "public" : "private",
          }),
          at,
        );
        const definition = JSON.stringify({ ...document, id, version });
        await db.transaction(async (tx) => {
          await tx.execute(
            "INSERT INTO knowledge_documents(id,scope,canonical_url,version,content_hash,discovered_at,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
            [
              id,
              scope,
              "https://example.com/" + id,
              version,
              "hash",
              "2027-01-01T00:00:00.000Z",
              definition,
            ],
          );
          await tx.execute(
            "INSERT INTO knowledge_document_versions(document_id,version,definition) VALUES($1,$2,$3)",
            [id, version, definition],
          );
        });
      };

      await seed("public-near", "public", "PostgreSQL vector search");
      await seed("private-near", "user:alice", "PostgreSQL private research");
      await seed("private-bob", "user:bob", "PG stored metadata");
      await seed("public-far", "public", "Query planning");
      await seed("other-model", "public", "Other embedding model");

      const embeddings = new DocumentEmbeddings(db.session);
      assert.equal(
        await embeddings.save(
          "alice",
          "public-near",
          1,
          "fixture-v1",
          [1, 0, 0],
        ),
        true,
      );
      assert.equal(
        await embeddings.save(
          "alice",
          "private-near",
          1,
          "fixture-v1",
          [1, 0.1, 0],
        ),
        true,
      );
      assert.equal(
        await embeddings.save(
          "alice",
          "private-bob",
          1,
          "fixture-v1",
          [1, 0, 0],
        ),
        false,
      );
      assert.equal(
        await embeddings.save("bob", "private-bob", 1, "fixture-v1", [1, 0, 0]),
        true,
      );
      assert.equal(
        await embeddings.save(
          "alice",
          "public-far",
          1,
          "fixture-v1",
          [0, 1, 0],
        ),
        true,
      );
      assert.equal(
        await embeddings.save("alice", "other-model", 1, "other", [1, 0, 0]),
        true,
      );
      assert.equal(
        await embeddings.save(
          "alice",
          "public-near",
          1,
          "fixture-v1",
          [1, 0, 0],
        ),
        false,
      );
      await assert.rejects(
        embeddings.save("alice", "public-near", 1, "zero", [0, 0, 0]),
      );
      const hits = await embeddings.nearest(
        "alice",
        "fixture-v1",
        [1, 0, 0],
        10,
      );
      assert.deepEqual(
        hits.map((hit) => hit.documentId),
        ["public-near", "private-near", "public-far"],
      );
      assert.deepEqual(
        await embeddings.nearest("alice", "fixture-v1", [1, 0], 10),
        [],
      );
      await db.transaction(async (tx) => {
        await tx.execute(
          "UPDATE knowledge_documents SET version=2 WHERE id='public-near'",
        );
        await tx.execute(
          "INSERT INTO knowledge_document_versions(document_id,version,definition) VALUES('public-near',2,'{}')",
        );
      });
      assert.deepEqual(
        (await embeddings.nearest("alice", "fixture-v1", [1, 0, 0], 10)).map(
          (hit) => hit.documentId,
        ),
        ["private-near", "public-far"],
      );
      const textHits = await db.session.rows(
        "SELECT id FROM knowledge_documents WHERE scope IN ('public',$1) AND search_document @@ to_tsquery('simple',$2) ORDER BY id",
        ["user:alice", "postgresql"],
      );
      assert.deepEqual(textHits, [
        { id: "private-near" },
        { id: "public-near" },
      ]);
      await assert.rejects(
        db.transaction(async (tx) => {
          await tx.execute(
            "INSERT INTO topics(id,definition) VALUES('rollback','{}')",
          );
          throw new Error("roll back");
        }),
        /roll back/,
      );
      assert.equal(
        await db.session.row("SELECT id FROM topics WHERE id='rollback'"),
        undefined,
      );
      await assert.rejects(
        db.session.execute(
          "INSERT INTO knowledge_document_embeddings(document_id,document_version,model,dimensions,embedding) VALUES('nonexistent',1,'bad',3,'[1,0,0]')",
        ),
      );
    } finally {
      await db.close();
      await admin.session.execute(
        "DROP SCHEMA IF EXISTS " + schema + " CASCADE",
      );
      await admin.close();
    }
  },
);
