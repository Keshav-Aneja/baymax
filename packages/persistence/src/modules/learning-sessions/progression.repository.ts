import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import {
  ReviewedCurriculumAttempt,
  ProgressionSelection,
  ProgressionApplyReceipt,
  type ProgressionDecision,
} from "@baymax/contracts/learning-sessions/progression";
import type { CurriculumProgressionRepository } from "@baymax/learning-session-engine/progression-authority";
import {
  PostgresDatabase,
  type PgSession,
} from "../../postgres/database.service.ts";
import {
  progressionDecisionRow,
  reviewedAttemptRow,
  progressionSelectionRow,
  curriculumPointerRow,
  reviewedEvidenceIdRow,
} from "./progression.validators.ts";

export {
  curriculumProgressionSchema,
  curriculumProgressionSelectionSchema,
} from "./progression.migration.ts";

/** Compare normalized object keys recursively, preserving semantic array order. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}
const equal = (left: unknown, right: unknown) =>
  JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

const selectionColumns =
  "user_id,curriculum_id,curriculum_revision,selection_version,decision_id,definition";
async function selection(
  db: PgSession,
  ownerId: string,
  curriculumId: string,
  revision: number,
) {
  const row = await db.row(
    "SELECT " +
      selectionColumns +
      " FROM curriculum_next_session_choices WHERE user_id=$1 AND curriculum_id=$2 AND curriculum_revision=$3 ORDER BY selection_version DESC LIMIT 1",
    [ownerId, curriculumId, revision],
  );
  return row ? progressionSelectionRow.parse(row).definition : undefined;
}
async function selectionForDecision(
  db: PgSession,
  ownerId: string,
  decisionId: string,
) {
  const row = await db.row(
    "SELECT " +
      selectionColumns +
      " FROM curriculum_next_session_choices WHERE user_id=$1 AND decision_id=$2",
    [ownerId, decisionId],
  );
  return row ? progressionSelectionRow.parse(row).definition : undefined;
}
export class PostgresCurriculumProgressionRepository implements CurriculumProgressionRepository {
  constructor(private readonly database: PostgresDatabase) {}

  selection(ownerId: string, curriculumId: string, revision: number) {
    return selection(this.database.session, ownerId, curriculumId, revision);
  }
  selectionForDecision(ownerId: string, decisionId: string) {
    return selectionForDecision(this.database.session, ownerId, decisionId);
  }
  applySelection(
    decision: ProgressionDecision,
    expectedRevision: number,
    at: string,
  ) {
    return this.database.transaction(async (db) => {
      if (
        decision.route === "pending" ||
        decision.route === "complete" ||
        !decision.activityId ||
        decision.curriculumRevision !== expectedRevision
      )
        throw new LearningSessionError({
          kind: "Conflict",
          message: "Decision has no eligible next-session choice",
        });
      const row = await db.row(
        "SELECT current_revision FROM learning_curricula WHERE user_id=$1 AND curriculum_id=$2 FOR UPDATE",
        [decision.ownerId, decision.curriculumId],
      );
      const current = curriculumPointerRow.parse(row).current_revision;
      const prior = await selectionForDecision(
        db,
        decision.ownerId,
        decision.decisionId,
      );
      if (prior)
        return ProgressionApplyReceipt.parse({
          status: "applied",
          curriculumRevision: prior.curriculumRevision,
          decisionId: prior.decisionId,
        });
      const existing = await selection(
        db,
        decision.ownerId,
        decision.curriculumId,
        expectedRevision,
      );
      const stale = () =>
        ProgressionApplyReceipt.parse({
          status: "stale",
          curriculumRevision: current,
        });
      if (
        current !== expectedRevision ||
        (existing?.selectionVersion ?? 0) !== decision.selectionVersion
      )
        return stale();
      const known = await db.row(
        "SELECT user_id,decision_id,curriculum_id,curriculum_revision,definition FROM curriculum_progression_decisions WHERE user_id=$1 AND decision_id=$2",
        [decision.ownerId, decision.decisionId],
      );
      if (
        !known ||
        !equal(progressionDecisionRow.parse(known).definition, decision)
      )
        return stale();
      const attempts = reviewedEvidenceIdRow
        .array()
        .parse(
          await db.rows(
            "SELECT evidence_id FROM curriculum_reviewed_attempts WHERE user_id=$1 AND curriculum_id=$2 ORDER BY evidence_id LIMIT 2001",
            [decision.ownerId, decision.curriculumId],
          ),
        )
        .map((value) => value.evidence_id);
      if (!equal(attempts, decision.inputEvidenceIds)) return stale();
      const value = ProgressionSelection.parse({
        ownerId: decision.ownerId,
        curriculumId: decision.curriculumId,
        curriculumRevision: expectedRevision,
        decisionId: decision.decisionId,
        selectionVersion: decision.selectionVersion + 1,
        targetOutcomeId: decision.targetOutcomeId,
        activityId: decision.activityId,
        selectedAt: at,
      });
      await db.execute(
        "INSERT INTO curriculum_next_session_choices(user_id,curriculum_id,curriculum_revision,selection_version,decision_id,definition) VALUES($1,$2,$3,$4,$5,$6)",
        [
          value.ownerId,
          value.curriculumId,
          value.curriculumRevision,
          value.selectionVersion,
          value.decisionId,
          JSON.stringify(value),
        ],
      );
      return ProgressionApplyReceipt.parse({
        status: "applied",
        curriculumRevision: value.curriculumRevision,
        decisionId: value.decisionId,
      });
    });
  }
  async attempts(ownerId: string, curriculumId: string) {
    return reviewedAttemptRow
      .array()
      .parse(
        await this.database.session.rows(
          "SELECT user_id,evidence_id,curriculum_id,curriculum_revision,lesson_revision,definition FROM curriculum_reviewed_attempts WHERE user_id=$1 AND curriculum_id=$2 ORDER BY attempted_at,evidence_id LIMIT 2001",
          [ownerId, curriculumId],
        ),
      )
      .map((row) => row.definition);
  }

  async saveAttempt(raw: ReviewedCurriculumAttempt) {
    const value = ReviewedCurriculumAttempt.parse(raw);
    return this.database.transaction(async (db) => {
      curriculumPointerRow.parse(
        await db.row(
          "SELECT current_revision FROM learning_curricula WHERE user_id=$1 AND curriculum_id=$2 FOR UPDATE",
          [value.ownerId, value.curriculumId],
        ),
      );

      await db.execute(
        "INSERT INTO curriculum_reviewed_attempts(user_id,evidence_id,curriculum_id,curriculum_revision,lesson_revision,definition,attempted_at) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,evidence_id) DO NOTHING",
        [
          value.ownerId,
          value.evidenceId,
          value.curriculumId,
          value.curriculumRevision,
          value.lessonRevision,
          JSON.stringify(value),
          value.attemptedAt,
        ],
      );
      const row = await db.row(
        "SELECT user_id,evidence_id,curriculum_id,curriculum_revision,lesson_revision,definition FROM curriculum_reviewed_attempts WHERE user_id=$1 AND evidence_id=$2",
        [value.ownerId, value.evidenceId],
      );
      const saved = reviewedAttemptRow.parse(row).definition;
      if (!equal(saved, value))
        throw new LearningSessionError({
          kind: "Conflict",
          message: "Review evidence ID reused with different bindings",
        });
      return saved;
    });
  }

  async decision(ownerId: string, decisionId: string) {
    const row = await this.database.session.row(
      "SELECT user_id,decision_id,curriculum_id,curriculum_revision,definition FROM curriculum_progression_decisions WHERE user_id=$1 AND decision_id=$2",
      [ownerId, decisionId],
    );
    return row ? progressionDecisionRow.parse(row).definition : undefined;
  }

  async saveDecision(value: ProgressionDecision) {
    return this.database.transaction(async (db) => {
      await db.execute(
        "INSERT INTO curriculum_progression_decisions(user_id,decision_id,curriculum_id,curriculum_revision,definition,created_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,decision_id) DO NOTHING",
        [
          value.ownerId,
          value.decisionId,
          value.curriculumId,
          value.curriculumRevision,
          JSON.stringify(value),
          value.createdAt,
        ],
      );
      const row = await db.row(
        "SELECT user_id,decision_id,curriculum_id,curriculum_revision,definition FROM curriculum_progression_decisions WHERE user_id=$1 AND decision_id=$2",
        [value.ownerId, value.decisionId],
      );
      const saved = progressionDecisionRow.parse(row).definition;
      // Stable decisions retain their original timestamp on retries.
      const candidate = { ...value, createdAt: saved.createdAt };
      if (!equal(candidate, saved))
        throw new Error("Progression decision key collision");
      return saved;
    });
  }
}
