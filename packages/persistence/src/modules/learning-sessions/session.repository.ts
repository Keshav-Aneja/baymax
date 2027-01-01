import type { LearningSessionRepository } from "@baymax/learning-session-engine/ports";
import type {
  StoredMaterial,
  SessionSnapshot,
  SessionEvent,
} from "@baymax/contracts/learning-sessions";
import type {
  PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import {
  materialRow,
  sessionRow,
  sessionEventRow,
} from "./session.validators.ts";

const materialColumns =
  "user_id,id,revision,plan_version,question_id,definition";
const sessionColumns =
  "user_id,id,run_id,material_id,material_revision,question_id,profile_version,definition";
const eventColumns =
  "user_id,id,session_id,kind,assessment_event_id,definition";
export class PostgresLearningSessionRepository implements LearningSessionRepository {
  constructor(
    private readonly db: PgSession,
    private readonly database: PostgresDatabase,
  ) {}
  transaction<A>(
    work: (tx: LearningSessionRepository) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (db) => {
      await db.execute("SELECT pg_advisory_xact_lock(642818735)");
      return work(new PostgresLearningSessionRepository(db, this.database));
    });
  }
  async findMaterial(ownerId: string, id: string, revision: string) {
    const row = await this.db.row(
      "SELECT " +
        materialColumns +
        " FROM learning_materials WHERE user_id=$1 AND id=$2 AND revision=$3",
      [ownerId, id, revision],
    );
    return row ? materialRow.parse(row).definition : undefined;
  }
  async materialsForPlan(ownerId: string, planVersion: string) {
    return materialRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT " +
            materialColumns +
            " FROM learning_materials WHERE user_id=$1 AND plan_version=$2 ORDER BY id,revision",
          [ownerId, planVersion],
        ),
      )
      .map((r) => r.definition);
  }
  async saveMaterial(value: StoredMaterial) {
    await this.db.execute(
      "INSERT INTO learning_materials(user_id,id,revision,question_id,plan_version,definition) VALUES($1,$2,$3,$4,$5,$6)",
      [
        value.ownerId,
        value.material.id,
        value.material.revision,
        value.material.checkId,
        value.material.planVersion,
        JSON.stringify(value),
      ],
    );
  }
  async findSession(ownerId: string, id: string) {
    const row = await this.db.row(
      "SELECT " +
        sessionColumns +
        " FROM learning_sessions WHERE user_id=$1 AND id=$2",
      [ownerId, id],
    );
    return row ? sessionRow.parse(row).definition : undefined;
  }
  async sessions(ownerId: string, limit: number) {
    return sessionRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT " +
            sessionColumns +
            " FROM learning_sessions WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT $2",
          [ownerId, limit],
        ),
      )
      .map((r) => r.definition);
  }
  async saveSession(value: SessionSnapshot) {
    await this.db.execute(
      "INSERT INTO learning_sessions(user_id,id,run_id,material_id,material_revision,profile_version,question_id,created_at,definition) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [
        value.ownerId,
        value.id,
        value.runId,
        value.materialId,
        value.materialRevision,
        value.profileVersion,
        value.questionId,
        value.createdAt,
        JSON.stringify(value),
      ],
    );
  }
  async event(ownerId: string, id: string) {
    const row = await this.db.row(
      "SELECT " +
        eventColumns +
        " FROM learning_session_events WHERE user_id=$1 AND id=$2",
      [ownerId, id],
    );
    return row ? sessionEventRow.parse(row).definition : undefined;
  }
  async resultForAssessment(ownerId: string, eventId: string) {
    const row = await this.db.row(
      "SELECT " +
        eventColumns +
        " FROM learning_session_events WHERE user_id=$1 AND kind='result' AND assessment_event_id=$2",
      [ownerId, eventId],
    );
    return row ? sessionEventRow.parse(row).definition : undefined;
  }
  async events(ownerId: string, sessionId: string) {
    return sessionEventRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT " +
            eventColumns +
            " FROM learning_session_events WHERE user_id=$1 AND session_id=$2 ORDER BY recorded_at,id",
          [ownerId, sessionId],
        ),
      )
      .map((r) => r.definition);
  }
  async recentEvents(ownerId: string, limit: number) {
    return sessionEventRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT " +
            eventColumns +
            " FROM learning_session_events WHERE user_id=$1 ORDER BY recorded_at DESC,id LIMIT $2",
          [ownerId, limit],
        ),
      )
      .map((r) => r.definition);
  }
  async saveEvent(value: SessionEvent) {
    await this.db.execute(
      "INSERT INTO learning_session_events(user_id,id,session_id,kind,recorded_at,assessment_event_id,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        value.ownerId,
        value.id,
        value.sessionId,
        value.kind,
        value.recordedAt,
        value.kind === "result" ? value.eventId : null,
        JSON.stringify(value),
      ],
    );
  }
}
