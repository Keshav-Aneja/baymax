import type { InstructionalDraftRepository } from "@baymax/learning-session-engine/drafts";
import {
  StoredInstructionalDraft,
  InstructionalOwnerReview,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import type {
  PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import { draftRow, ownerReviewRow } from "./authoring.validators.ts";

export class PostgresInstructionalDraftRepository implements InstructionalDraftRepository {
  constructor(
    private readonly db: PgSession,
    private readonly database: PostgresDatabase,
  ) {}
  transaction<A>(
    work: (tx: InstructionalDraftRepository) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (db) => {
      await db.execute("SELECT pg_advisory_xact_lock(642818736)");
      return work(new PostgresInstructionalDraftRepository(db, this.database));
    });
  }
  async find(ownerId: string, runId: string) {
    const row = await this.db.row(
      "SELECT user_id,run_id,definition FROM instructional_drafts WHERE user_id=$1 AND run_id=$2",
      [ownerId, runId],
    );
    return row ? draftRow.parse(row).definition : undefined;
  }
  async approvedRuns(
    ownerId: string,
    curriculumId: string,
    lessonRevision?: string,
  ) {
    const rows = await this.db.rows(
      "SELECT d.user_id,d.run_id,d.definition FROM instructional_drafts d JOIN instructional_owner_reviews r ON " +
        "r.user_id=d.user_id AND r.run_id=d.run_id AND r.revision=d.definition->'result'->'draft'->>'revision' " +
        "WHERE d.user_id=$1 AND d.definition->'result'->'draft'->'session'->>'curriculumId'=$2 " +
        "AND r.definition->>'disposition' IN ('approved-rich-candidate','linked-approved-material') " +
        (lessonRevision === undefined ? "" : "AND r.revision=$3 ") +
        "ORDER BY d.created_at DESC,d.run_id LIMIT 128",
      lessonRevision === undefined
        ? [ownerId, curriculumId]
        : [ownerId, curriculumId, lessonRevision],
    );
    return draftRow
      .array()
      .parse(rows)
      .map((row) => row.definition);
  }
  async save(value: StoredInstructionalDraft) {
    const parsed = StoredInstructionalDraft.parse(value);
    await this.db.execute(
      "INSERT INTO instructional_drafts(user_id,run_id,created_at,definition) VALUES($1,$2,$3,$4)",
      [parsed.ownerId, parsed.runId, parsed.createdAt, JSON.stringify(parsed)],
    );
  }
  async findReview(ownerId: string, runId: string, revision: string) {
    const row = await this.db.row(
      "SELECT user_id,run_id,revision,material_id,material_revision,definition FROM instructional_owner_reviews WHERE user_id=$1 AND run_id=$2 AND revision=$3",
      [ownerId, runId, revision],
    );
    return row ? ownerReviewRow.parse(row).definition : undefined;
  }
  async saveReview(value: InstructionalOwnerReview) {
    const parsed = InstructionalOwnerReview.parse(value);
    await this.db.execute(
      "INSERT INTO instructional_owner_reviews(user_id,run_id,revision,reviewed_at,material_id,material_revision,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        parsed.ownerId,
        parsed.runId,
        parsed.revision,
        parsed.reviewedAt,
        parsed.material?.id ?? null,
        parsed.material?.revision ?? null,
        JSON.stringify(parsed),
      ],
    );
  }
}
