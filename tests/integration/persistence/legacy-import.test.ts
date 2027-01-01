import { LearnerProfile } from "@baymax/contracts/user-preference-engine";
import { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  PostgresDatabase,
  importLegacySqlite,
} from "@baymax/persistence/postgres";
import { migration } from "../../../packages/persistence/src/modules/user-preference-engine/migration.ts";
import { knowledgeMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/migration.ts";
import { discoveryMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/discovery.migration.ts";
import { sourceIntelligenceMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/source-intelligence.migration.ts";
import { learningMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/learning.migration.ts";
import { explorationMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/exploration.migration.ts";
import { opportunitiesMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/opportunities.migration.ts";
import { orchestrationMigration } from "../../../packages/persistence/src/modules/knowledge-opportunities/orchestration.migration.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";

test("legacy import preserves snapshots, parent relationships, immutable document versions, and source data", async (t) => {
  const url = await isolatedDatabase(t);
  const path = await mkdtemp(join(tmpdir(), "baymax-legacy-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  const file = join(path, "legacy.sqlite");
  const source = new DatabaseSync(file);
  const at = "2027-01-01T00:00:00.000Z";
  const initial = LearnerProfile.parse({
    userId: "alice",
    version: 0,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  });
  const manual = defineSource(
    "alice",
    { name: "legacy source", kind: "manual", access: "public" },
    at,
  );
  const first = normalizeDocument(
    "alice",
    manual,
    DocumentInput.parse({
      title: "database design old",
      canonicalUrl: "https://example.com/db",
      type: "article",
      access: "public",
    }),
    at,
  );
  const current = {
    ...normalizeDocument(
      "alice",
      manual,
      DocumentInput.parse({
        title: "database design",
        canonicalUrl: "https://example.com/db",
        type: "article",
        access: "public",
      }),
      at,
    ),
    version: 2,
  };
  try {
    for (const sql of [
      migration,
      knowledgeMigration,
      discoveryMigration,
      sourceIntelligenceMigration,
      learningMigration,
      explorationMigration,
      opportunitiesMigration,
      orchestrationMigration,
    ])
      source.exec(sql);
    source
      .prepare("INSERT INTO topics(id,definition) VALUES(?,?)")
      .run(
        "parent",
        JSON.stringify({
          id: "parent",
          kind: "topic",
          label: "Parent",
          aliases: [],
        }),
      );
    source
      .prepare("INSERT INTO topics(id,definition,parent_id) VALUES(?,?,?)")
      .run(
        "child",
        JSON.stringify({
          id: "child",
          kind: "topic",
          label: "Child",
          aliases: [],
          parentId: "parent",
        }),
        "parent",
      );
    source
      .prepare(
        "INSERT INTO profile_versions(user_id,version,snapshot,event_id) VALUES(?,?,?,?)",
      )
      .run("alice", 0, JSON.stringify(initial), null);
    source
      .prepare(
        "INSERT INTO profile_versions(user_id,version,snapshot,event_id) VALUES(?,?,?,?)",
      )
      .run("alice", 1, JSON.stringify({ ...initial, version: 1 }), "e1");
    source
      .prepare(
        "INSERT INTO knowledge_sources(id,scope,definition) VALUES(?,?,?)",
      )
      .run(manual.id, "public", JSON.stringify(manual));
    source
      .prepare("INSERT INTO knowledge_subscriptions VALUES(?,?)")
      .run("alice", manual.id);
    source
      .prepare(
        "INSERT INTO knowledge_documents(id,scope,canonical_url,version,content_hash,discovered_at,definition) VALUES(?,?,?,?,?,?,?)",
      )
      .run(
        current.id,
        current.scope,
        current.content.canonicalUrl,
        current.version,
        current.contentHash,
        at,
        JSON.stringify(current),
      );
    source
      .prepare("INSERT INTO knowledge_document_versions VALUES(?,?,?)")
      .run(first.id, 1, JSON.stringify(first));
    source
      .prepare("INSERT INTO knowledge_document_versions VALUES(?,?,?)")
      .run(current.id, 2, JSON.stringify(current));
  } finally {
    source.close();
  }
  const target = new PostgresDatabase(url);
  try {
    const counts = await importLegacySqlite(file, target);
    assert.equal(counts.profile_versions, 2);
    assert.equal(counts.knowledge_document_versions, 2);
    assert.deepEqual(
      await target.session.rows("SELECT id,parent_id FROM topics ORDER BY id"),
      [
        { id: "child", parent_id: "parent" },
        { id: "parent", parent_id: null },
      ],
    );
    assert.equal(
      (
        await target.session.rows(
          "SELECT document_id FROM knowledge_document_versions WHERE document_id=$1",
          [current.id],
        )
      ).length,
      2,
    );
    assert.deepEqual(
      await target.session.rows(
        "SELECT id FROM knowledge_documents WHERE search_document @@ to_tsquery('simple','database')",
      ),
      [{ id: current.id }],
    );
    await assert.rejects(importLegacySqlite(file, target), /not empty/);
    const unchanged = new DatabaseSync(file, { readOnly: true });
    try {
      assert.equal(
        unchanged
          .prepare("SELECT COUNT(*) AS total FROM profile_versions")
          .get()?.total,
        2,
      );
    } finally {
      unchanged.close();
    }
  } finally {
    await target.close();
  }
});
