import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { z } from "zod";
import {
  PostgresDatabase,
  migratePostgres,
} from "@baymax/persistence/postgres";
import {
  LessonAuthoringResult,
  StoredInstructionalDraft,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import { instructionalDraftSchema } from "../../../packages/persistence/src/modules/learning-sessions/authoring.migration.ts";
import { PostgresInstructionalDraftRepository } from "../../../packages/persistence/src/modules/learning-sessions/authoring.repository.ts";

// This test deliberately consumes an actual opt-in live-model result. No
// invented draft or mocked model answer can satisfy this integration probe.
const reportPath = process.env.BAYMAX_LIVE_LESSON_REPORT;
test(
  "round-trip a real instructional draft privately and preserve the exact review identity",
  {
    skip: !reportPath
      ? "Supply BAYMAX_LIVE_LESSON_REPORT from live instructional evaluation."
      : false,
  },
  async () => {
    if (!reportPath) throw new Error("Live report path required");
    const report = z
      .object({ mode: z.literal("live-model"), result: LessonAuthoringResult })
      .parse(JSON.parse(await readFile(reportPath, "utf8")));
    const isolation = await createTestDatabase();
    const db = new PostgresDatabase(isolation.url);
    try {
      await migratePostgres(db);
      const relation = await db.session.row(
        "SELECT to_regclass('instructional_drafts')::text AS table_name",
      );
      if (!relation?.table_name)
        await db.session.execute(instructionalDraftSchema);
      const repo = new PostgresInstructionalDraftRepository(db.session, db);
      const ownerId = "live-probe-owner";
      const runId = "live-instructional-probe";
      const record = StoredInstructionalDraft.parse({
        ownerId,
        runId,
        createdAt: new Date().toISOString(),
        result: report.result,
      });
      await repo.transaction((tx) => tx.save(record));
      assert.deepEqual(await repo.find(ownerId, runId), record);
      assert.equal(await repo.find("another-owner", runId), undefined);
      await assert.rejects(repo.transaction((tx) => tx.save(record)));
      const draft = record.result.draft;
      assert.ok(
        draft,
        "Real call must have generated an actual draft revision",
      );
      const review = {
        ownerId,
        runId,
        revision: draft.revision,
        reviewedAt: new Date().toISOString(),
        disposition: "rejected" as const,
      };
      await repo.transaction((tx) => tx.saveReview(review));
      assert.deepEqual(
        await repo.findReview(ownerId, runId, draft.revision),
        review,
      );
      assert.equal(
        await repo.findReview("another-owner", runId, draft.revision),
        undefined,
      );
      await assert.rejects(repo.transaction((tx) => tx.saveReview(review)));
      assert.deepEqual(
        await repo.approvedRuns(ownerId, draft.session.curriculumId),
        [],
      );
      assert.deepEqual(
        await repo.approvedRuns(
          ownerId,
          draft.session.curriculumId,
          draft.revision,
        ),
        [],
      );
    } finally {
      await db.close();
      await isolation.close();
    }
  },
);
