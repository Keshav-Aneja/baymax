import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { FreeResponseAttempt } from "@baymax/contracts/learning-sessions/free-response";
import { type FreeResponseRepository } from "@baymax/learning-session-engine/free-response-authority";
import { ownerReviewEvidence } from "@baymax/learning-session-engine/free-response-policy";
import {
  type PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import { responseAttemptRow } from "./free-response.validators.ts";
import {
  reviewedAttemptRow,
  curriculumPointerRow,
} from "./progression.validators.ts";

export { freeResponseSchema } from "./progression.migration.ts";
const columns =
  "user_id,attempt_id,curriculum_id,lesson_revision,status,definition";
const leaseMs = 120_000;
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
const equals = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function sameAnswer(left: FreeResponseAttempt, right: FreeResponseAttempt) {
  return (
    left.ownerId === right.ownerId &&
    left.attemptId === right.attemptId &&
    left.answer === right.answer &&
    left.answerRevision === right.answerRevision &&
    equals(left.binding, right.binding)
  );
}
async function read(
  db: PgSession,
  ownerId: string,
  attemptId: string,
  lock = false,
) {
  const row = await db.row(
    "SELECT " +
      columns +
      " FROM curriculum_free_response_attempts WHERE user_id=$1 AND attempt_id=$2" +
      (lock ? " FOR UPDATE" : ""),
    [ownerId, attemptId],
  );
  return row ? responseAttemptRow.parse(row).definition : undefined;
}
async function existing(db: PgSession, ownerId: string, attemptId: string) {
  const record = await read(db, ownerId, attemptId, true);
  if (!record)
    throw new LearningSessionError({
      kind: "Conflict",
      message: "Free response attempt not found",
    });
  return record;
}
async function update(db: PgSession, record: FreeResponseAttempt) {
  const checked = FreeResponseAttempt.parse(record);
  const updated = await db.execute(
    "UPDATE curriculum_free_response_attempts SET status=$3,definition=$4 WHERE user_id=$1 AND attempt_id=$2",
    [
      checked.ownerId,
      checked.attemptId,
      checked.status,
      JSON.stringify(checked),
    ],
  );
  if (updated !== 1)
    throw new LearningSessionError({
      kind: "Conflict",
      message: "Free response state changed",
    });
  return checked;
}
function base(record: FreeResponseAttempt) {
  return {
    ownerId: record.ownerId,
    attemptId: record.attemptId,
    binding: record.binding,
    answer: record.answer,
    answerRevision: record.answerRevision,
    submittedAt: record.submittedAt,
  };
}
export class PostgresFreeResponseRepository implements FreeResponseRepository {
  constructor(private readonly database: PostgresDatabase) {}
  read(ownerId: string, attemptId: string) {
    return read(this.database.session, ownerId, attemptId);
  }
  submit(record: Extract<FreeResponseAttempt, { status: "submitted" }>) {
    return this.database.transaction(async (db) => {
      await db.execute(
        "INSERT INTO curriculum_free_response_attempts(user_id,attempt_id,curriculum_id,lesson_revision,status,definition,submitted_at) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,attempt_id) DO NOTHING",
        [
          record.ownerId,
          record.attemptId,
          record.binding.curriculumId,
          record.binding.lessonRevision,
          record.status,
          JSON.stringify(record),
          record.submittedAt,
        ],
      );
      const prior = await existing(db, record.ownerId, record.attemptId);
      if (!sameAnswer(prior, record))
        throw new LearningSessionError({
          kind: "Conflict",
          message: "Attempt ID reused with different answer or lesson binding",
        });
      return prior;
    });
  }
  claim(ownerId: string, attemptId: string, requestId: string, at: string) {
    return this.database.transaction(async (db) => {
      const prior = await existing(db, ownerId, attemptId);
      if (
        prior.status === "reviewed" ||
        prior.status === "advice-ready" ||
        (prior.status === "advice-blocked" && prior.requestId === requestId) ||
        (prior.status === "grading" &&
          (prior.requestId === requestId ||
            Date.parse(at) - Date.parse(prior.claimedAt) < leaseMs))
      )
        return { record: prior, claimed: false };
      // An expired ambiguous prior model operation requires a new explicit
      // request ID. Same-request retry can never dispatch the paid call twice.
      const next: Extract<FreeResponseAttempt, { status: "grading" }> = {
        ...base(prior),
        status: "grading",
        requestId,
        claimedAt: at,
      };
      return { record: await update(db, next), claimed: true };
    });
  }
  settle(
    record: Extract<
      FreeResponseAttempt,
      { status: "advice-ready" | "advice-blocked" }
    >,
  ) {
    return this.database.transaction(async (db) => {
      const prior = await existing(db, record.ownerId, record.attemptId);
      if (equals(prior, record)) return prior;
      if (
        !sameAnswer(prior, record) ||
        prior.status !== "grading" ||
        prior.requestId !== record.requestId
      )
        throw new LearningSessionError({
          kind: "Conflict",
          message: "Old or changed advisory operation cannot settle",
        });
      return update(db, record);
    });
  }
  review(record: Extract<FreeResponseAttempt, { status: "reviewed" }>) {
    return this.database.transaction(async (db) => {
      // Serialize revision and reviewed evidence updates with next-session
      // selection. Owner approval never moves the curriculum pointer.
      const pointer = curriculumPointerRow.parse(
        await db.row(
          "SELECT current_revision FROM learning_curricula WHERE user_id=$1 AND curriculum_id=$2 FOR UPDATE",
          [record.ownerId, record.binding.curriculumId],
        ),
      );

      const prior = await existing(db, record.ownerId, record.attemptId);
      if (
        prior.status === "reviewed" &&
        sameAnswer(prior, record) &&
        equals(prior.advice, record.advice) &&
        equals(prior.evidence, record.evidence)
      )
        return prior;
      if (pointer.current_revision !== record.binding.curriculumRevision)
        throw new LearningSessionError({
          kind: "Conflict",
          message: "The curriculum revision changed before owner review",
        });
      if (
        prior.status !== "advice-ready" ||
        !sameAnswer(prior, record) ||
        !equals(prior.advice, record.advice) ||
        !equals(ownerReviewEvidence(prior), record.evidence)
      )
        throw new LearningSessionError({
          kind: "Conflict",
          message:
            "Review must bind the exact recorded advisory and reviewed answer",
        });
      const value = record.evidence;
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
      if (!equals(reviewedAttemptRow.parse(row).definition, value))
        throw new Error("Reviewed attempt evidence ID collision");
      // The owner-scoped reviewed evidence and terminal state commit together.
      return update(db, record);
    });
  }
}
