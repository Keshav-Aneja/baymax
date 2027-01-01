import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Effect, Layer } from "effect";
import { z } from "zod";
import {
  type AssessmentQuestion,
  LearnerProfile,
  type IntelligenceEvent,
  type Topic,
} from "@baymax/contracts/user-preference-engine";
import {
  Repository,
  type IntelligenceRepository,
} from "@baymax/user-preference-engine/ports";
import {
  DomainError,
  PersistenceError,
} from "@baymax/user-preference-engine/errors";
import { normalizeTopicName } from "@baymax/user-preference-engine/policies/topic-name";
import { canonical } from "@baymax/user-preference-engine/policies/canonical";
import { migration } from "./migration.ts";

import {
  json,
  topicRow,
  questionRow,
  evidenceRow,
  fingerprintRow,
  versionRow,
  historyRow,
} from "./row-codecs.ts";
export class SqliteRepository implements IntelligenceRepository {
  private readonly db: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    try {
      this.db.exec(
        "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;",
      );
      this.db.exec(migration);
    } catch (cause) {
      this.db.close();
      throw cause;
    }
  }

  close(): void {
    this.db.close();
  }
  transaction<A>(work: () => A extends PromiseLike<unknown> ? never : A): A {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      this.db.exec("COMMIT");
      return value;
    } catch (cause) {
      this.db.exec("ROLLBACK");
      throw cause;
    }
  }

  private ensureUser(userId: string, at: string): void {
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
    this.db
      .prepare(
        "INSERT OR IGNORE INTO profile_versions(user_id,version,snapshot) VALUES(?,?,?)",
      )
      .run(userId, 0, JSON.stringify(profile));
  }
  profile(userId: string, at: string, version?: number): LearnerProfile {
    this.ensureUser(userId, at);
    const row =
      version === undefined
        ? this.db
            .prepare(
              "SELECT snapshot FROM profile_versions WHERE user_id=? ORDER BY version DESC LIMIT 1",
            )
            .get(userId)
        : this.db
            .prepare(
              "SELECT snapshot FROM profile_versions WHERE user_id=? AND version=?",
            )
            .get(userId, version);
    if (!row)
      throw new DomainError({
        kind: "NotFound",
        message: "Profile version not found",
      });
    return LearnerProfile.parse(json(row.snapshot));
  }
  versions(userId: string, at: string) {
    this.ensureUser(userId, at);
    return z
      .array(versionRow)
      .parse(
        this.db
          .prepare(
            "SELECT version,event_id AS eventId FROM profile_versions WHERE user_id=? ORDER BY version DESC",
          )
          .all(userId),
      );
  }
  saveSnapshot(profile: LearnerProfile, eventId: string): void {
    this.db
      .prepare(
        "INSERT INTO profile_versions(user_id,version,snapshot,event_id) VALUES(?,?,?,?)",
      )
      .run(profile.userId, profile.version, JSON.stringify(profile), eventId);
  }
  topics() {
    return z
      .array(topicRow)
      .parse(
        this.db.prepare("SELECT definition FROM topics ORDER BY id").all(),
      );
  }
  resolve(name: string) {
    const row = this.db
      .prepare(
        "SELECT definition FROM topics JOIN topic_names ON topics.id=topic_names.topic_id WHERE name=?",
      )
      .get(normalizeTopicName(name));
    return row === undefined ? undefined : topicRow.parse(row);
  }
  findTopic(id: string) {
    const row = this.db
      .prepare("SELECT definition FROM topics WHERE id=?")
      .get(id);
    return row === undefined ? undefined : topicRow.parse(row);
  }
  insertTopic(topic: Topic): Topic {
    const existing = this.findTopic(topic.id);
    if (existing) {
      if (canonical(existing) === canonical(topic)) return topic;
      throw new DomainError({
        kind: "Conflict",
        message: "Canonical topic ID already exists",
      });
    }
    if (topic.parentId && !this.findTopic(topic.parentId))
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
      if (this.resolve(name))
        throw new DomainError({
          kind: "Conflict",
          message: "Topic name or alias already exists",
        });
    }
    this.db
      .prepare("INSERT INTO topics(id,definition,parent_id) VALUES(?,?,?)")
      .run(topic.id, JSON.stringify(topic), topic.parentId ?? null);
    for (const name of names)
      this.db
        .prepare("INSERT INTO topic_names(name,topic_id) VALUES(?,?)")
        .run(name, topic.id);
    return topic;
  }
  addQuestion(
    userId: string,
    question: AssessmentQuestion,
  ): AssessmentQuestion {
    const row = this.db
      .prepare(
        "SELECT definition FROM assessment_questions WHERE user_id=? AND id=?",
      )
      .get(userId, question.id);
    if (row) {
      if (canonical(questionRow.parse(row)) === canonical(question))
        return question;
      throw new DomainError({
        kind: "Conflict",
        message: "Question ID already exists",
      });
    }
    this.db
      .prepare(
        "INSERT INTO assessment_questions(user_id,id,definition) VALUES(?,?,?)",
      )
      .run(userId, question.id, JSON.stringify(question));
    return question;
  }
  question(userId: string, id: string): AssessmentQuestion {
    const row = this.db
      .prepare(
        "SELECT definition FROM assessment_questions WHERE user_id=? AND id=?",
      )
      .get(userId, id);
    if (!row)
      throw new DomainError({
        kind: "NotFound",
        message: "Assessment question not found",
      });
    return questionRow.parse(row);
  }
  questions(userId: string) {
    return z
      .array(questionRow)
      .parse(
        this.db
          .prepare(
            "SELECT definition FROM assessment_questions WHERE user_id=? ORDER BY id",
          )
          .all(userId),
      );
  }
  evidence(userId: string, limit: number) {
    return z
      .array(evidenceRow)
      .parse(
        this.db
          .prepare(
            "SELECT * FROM evidence WHERE user_id=? ORDER BY recorded_at DESC,rowid DESC LIMIT ?",
          )
          .all(userId, limit),
      );
  }
  findEvidence(userId: string, id: string) {
    const row = this.db
      .prepare("SELECT * FROM evidence WHERE user_id=? AND id=?")
      .get(userId, id);
    return row === undefined ? undefined : evidenceRow.parse(row);
  }
  fingerprint(userId: string, id: string) {
    const row = this.db
      .prepare(
        "SELECT fingerprint,outcome,profile_version FROM evidence WHERE user_id=? AND id=?",
      )
      .get(userId, id);
    return row === undefined ? undefined : fingerprintRow.parse(row);
  }
  history(userId: string, type: IntelligenceEvent["type"], since?: string) {
    const base =
      "SELECT event,recorded_at FROM evidence WHERE user_id=? AND json_extract(event,'$.type')=?";
    const rows =
      since === undefined
        ? this.db.prepare(base + " ORDER BY rowid").all(userId, type)
        : this.db
            .prepare(base + " AND recorded_at>=? ORDER BY rowid")
            .all(userId, type, since);
    return z.array(historyRow).parse(rows);
  }
  appendEvidence(
    input: Parameters<IntelligenceRepository["appendEvidence"]>[0],
  ): void {
    this.db
      .prepare(
        "INSERT INTO evidence(user_id,id,actor,fingerprint,event,recorded_at,outcome,profile_version) VALUES(?,?,?,?,?,?,?,?)",
      )
      .run(
        input.userId,
        input.event.id,
        input.actor,
        input.fingerprint,
        JSON.stringify(input.event),
        input.recordedAt,
        input.outcome,
        input.profileVersion,
      );
  }
}
export function sqliteLayer(path: string) {
  return Layer.scoped(
    Repository,
    Effect.acquireRelease(
      Effect.try({
        try: () => new SqliteRepository(path),
        catch: (cause) =>
          new PersistenceError({ operation: "open database", cause }),
      }),
      (repository) => Effect.sync(() => repository.close()),
    ),
  );
}
