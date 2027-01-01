import type {
  PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import {
  type AssessmentQuestion,
  type LearnerProfile,
  type IntelligenceEvent,
  type Topic,
} from "@baymax/contracts/user-preference-engine";
import { type IntelligenceRepository } from "@baymax/user-preference-engine/ports";
import { DomainError } from "@baymax/user-preference-engine/errors";
import { normalizeTopicName } from "@baymax/user-preference-engine/policies/topic-name";
import { canonical } from "@baymax/user-preference-engine/policies/canonical";

import {
  profileRow,
  topicRow,
  questionRow,
  evidenceRow,
  fingerprintRow,
  versionRows,
  historyRows,
  questionRows,
  topicRows,
  evidenceRows,
} from "./row-codecs.ts";
export class PostgresIntelligenceRepository implements IntelligenceRepository {
  constructor(
    private readonly db: PgSession,
    private readonly database: PostgresDatabase,
  ) {}
  async transaction<A>(
    work: (repository: IntelligenceRepository) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (tx) => {
      await tx.execute("SELECT pg_advisory_xact_lock(642818731)");
      return work(new PostgresIntelligenceRepository(tx, this.database));
    });
  }
  private async ensureUser(userId: string, at: string): Promise<void> {
    const profile: LearnerProfile = {
      userId,
      version: 0,
      updatedAt: at,
      preferences: [],
      goals: [],
      sourcePreferences: [],
      contentPreferences: {},
      knowledge: [],
      behaviour: [],
      behaviourCorrections: [],
      context: [],
      exploration: [],
      explorationLinks: [],
      explorationBudget: { percent: 10, editionSize: 10, evidenceIds: [] },
      explorationCandidates: [],
    };
    await this.db.execute(
      "INSERT INTO profile_versions(user_id,version,snapshot) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [userId, 0, JSON.stringify(profile)],
    );
  }
  async profile(
    userId: string,
    at: string,
    version?: number,
  ): Promise<LearnerProfile> {
    await this.ensureUser(userId, at);
    const row =
      version === undefined
        ? await this.db.row(
            "SELECT snapshot FROM profile_versions WHERE user_id=$1 ORDER BY version DESC LIMIT 1",
            [userId],
          )
        : await this.db.row(
            "SELECT snapshot FROM profile_versions WHERE user_id=$1 AND version=$2",
            [userId, version],
          );
    if (!row)
      throw new DomainError({
        kind: "NotFound",
        message: "Profile version not found",
      });
    return profileRow.parse(row);
  }
  async versions(userId: string, at: string) {
    await this.ensureUser(userId, at);
    return versionRows.parse(
      await this.db.rows(
        'SELECT version,event_id AS "eventId" FROM profile_versions WHERE user_id=$1 ORDER BY version DESC',
        [userId],
      ),
    );
  }
  async saveSnapshot(profile: LearnerProfile, eventId: string): Promise<void> {
    await this.db.execute(
      "INSERT INTO profile_versions(user_id,version,snapshot,event_id) VALUES($1,$2,$3,$4)",
      [profile.userId, profile.version, JSON.stringify(profile), eventId],
    );
  }
  async topics() {
    return topicRows.parse(
      await this.db.rows("SELECT definition FROM topics ORDER BY id", []),
    );
  }
  async resolve(name: string) {
    const row = await this.db.row(
      "SELECT definition FROM topics JOIN topic_names ON topics.id=topic_names.topic_id WHERE name=$1",
      [normalizeTopicName(name)],
    );
    return row === undefined ? undefined : topicRow.parse(row);
  }
  async findTopic(id: string) {
    const row = await this.db.row("SELECT definition FROM topics WHERE id=$1", [
      id,
    ]);
    return row === undefined ? undefined : topicRow.parse(row);
  }
  async insertTopic(topic: Topic): Promise<Topic> {
    const existing = await this.findTopic(topic.id);
    if (existing) {
      if (canonical(existing) === canonical(topic)) return topic;
      throw new DomainError({
        kind: "Conflict",
        message: "Canonical topic ID already exists",
      });
    }
    if (topic.parentId && !(await this.findTopic(topic.parentId)))
      throw new DomainError({
        kind: "InvalidInput",
        message: "Unknown parent topic",
      });
    const names = [
      ...new Set(
        [topic.id, topic.label, ...topic.aliases].map(normalizeTopicName),
      ),
    ];
    for (const name of names) {
      if (await this.resolve(name))
        throw new DomainError({
          kind: "Conflict",
          message: "Topic name or alias already exists",
        });
    }
    await this.db.execute(
      "INSERT INTO topics(id,definition,parent_id) VALUES($1,$2,$3)",
      [topic.id, JSON.stringify(topic), topic.parentId ?? null],
    );
    for (const name of names)
      await this.db.execute(
        "INSERT INTO topic_names(name,topic_id) VALUES($1,$2)",
        [name, topic.id],
      );
    return topic;
  }
  async addQuestion(
    userId: string,
    question: AssessmentQuestion,
  ): Promise<AssessmentQuestion> {
    const row = await this.db.row(
      "SELECT definition FROM assessment_questions WHERE user_id=$1 AND id=$2",
      [userId, question.id],
    );
    if (row) {
      if (canonical(questionRow.parse(row)) === canonical(question))
        return question;
      throw new DomainError({
        kind: "Conflict",
        message: "Question ID already exists",
      });
    }
    await this.db.execute(
      "INSERT INTO assessment_questions(user_id,id,definition) VALUES($1,$2,$3)",
      [userId, question.id, JSON.stringify(question)],
    );
    return question;
  }
  async question(userId: string, id: string): Promise<AssessmentQuestion> {
    const row = await this.db.row(
      "SELECT definition FROM assessment_questions WHERE user_id=$1 AND id=$2",
      [userId, id],
    );
    if (!row)
      throw new DomainError({
        kind: "NotFound",
        message: "Assessment question not found",
      });
    return questionRow.parse(row);
  }
  async questions(userId: string) {
    return questionRows.parse(
      await this.db.rows(
        "SELECT definition FROM assessment_questions WHERE user_id=$1 ORDER BY id",
        [userId],
      ),
    );
  }
  async evidence(userId: string, limit: number) {
    return evidenceRows.parse(
      await this.db.rows(
        "SELECT * FROM evidence WHERE user_id=$1 ORDER BY recorded_at DESC,sequence DESC LIMIT $2",
        [userId, limit],
      ),
    );
  }
  async findEvidenceBatch(userId: string, ids: string[]) {
    if (!ids.length) return [];
    return evidenceRows.parse(
      await this.db.rows(
        "SELECT * FROM evidence WHERE user_id=$1 AND id IN (SELECT jsonb_array_elements_text($2::jsonb))",
        [userId, JSON.stringify(ids)],
      ),
    );
  }
  async findEvidence(userId: string, id: string) {
    const row = await this.db.row(
      "SELECT * FROM evidence WHERE user_id=$1 AND id=$2",
      [userId, id],
    );
    return row === undefined ? undefined : evidenceRow.parse(row);
  }
  async fingerprint(userId: string, id: string) {
    const row = await this.db.row(
      "SELECT fingerprint,outcome,profile_version FROM evidence WHERE user_id=$1 AND id=$2",
      [userId, id],
    );
    return row === undefined ? undefined : fingerprintRow.parse(row);
  }
  async history(
    userId: string,
    type: IntelligenceEvent["type"],
    since?: string,
  ) {
    const base =
      "SELECT event,recorded_at FROM evidence WHERE user_id=$1 AND event->>'type'=$2";
    const rows =
      since === undefined
        ? await this.db.rows(base + " ORDER BY sequence", [userId, type])
        : await this.db.rows(base + " AND recorded_at>=$3 ORDER BY sequence", [
            userId,
            type,
            since,
          ]);
    return historyRows.parse(rows);
  }
  async appendEvidence(
    input: Parameters<IntelligenceRepository["appendEvidence"]>[0],
  ): Promise<void> {
    await this.db.execute(
      "INSERT INTO evidence(user_id,id,actor,fingerprint,event,recorded_at,outcome,profile_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        input.userId,
        input.event.id,
        input.actor,
        input.fingerprint,
        JSON.stringify(input.event),
        input.recordedAt,
        input.outcome,
        input.profileVersion,
      ],
    );
  }
}
