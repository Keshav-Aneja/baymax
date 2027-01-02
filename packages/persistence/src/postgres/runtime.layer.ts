import { InstructionalDraftStore } from "@baymax/learning-session-engine/drafts";
import { CurriculumProgressionStore } from "@baymax/learning-session-engine/progression-authority";
import { FreeResponseStore } from "@baymax/learning-session-engine/free-response-authority";
import { PostgresInstructionalDraftRepository } from "../modules/learning-sessions/authoring.repository.ts";
import { PostgresCurriculumProgressionRepository } from "../modules/learning-sessions/progression.repository.ts";
import { PostgresFreeResponseRepository } from "../modules/learning-sessions/free-response.repository.ts";
import { LearningSessionStore } from "@baymax/learning-session-engine/ports";
import { PostgresLearningSessionRepository } from "../modules/learning-sessions/session.repository.ts";
import { ToolLedger } from "@baymax/knowledge-opportunity-engine/research-gateway";
import { PostgresGatewayLedger } from "../modules/research-gateway/ledger.repository.ts";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { PostgresResearchRepository } from "../modules/research-curation/ranking.repository.ts";
import { Context, Effect, Layer } from "effect";
import { Repository } from "@baymax/user-preference-engine/ports";
import { KnowledgeStore } from "@baymax/knowledge-opportunity-engine/ports";
import { PersistenceError } from "@baymax/user-preference-engine/errors";
import { PostgresDatabase } from "./database.service.ts";
import { migratePostgres } from "./schema.migration.ts";
import { PostgresIntelligenceRepository } from "../modules/user-preference-engine/postgres.ts";
import { PostgresKnowledgeRepository } from "../modules/knowledge-opportunities/postgres.ts";

class Database extends Context.Tag("@baymax/PostgresDatabase")<
  Database,
  PostgresDatabase
>() {}

export function postgresRepositories(connectionString: string) {
  const database = Layer.scoped(
    Database,
    Effect.acquireRelease(
      Effect.try({
        try: () => new PostgresDatabase(connectionString),
        catch: (cause) =>
          new PersistenceError({ operation: "open PostgreSQL", cause }),
      }),
      (db) => Effect.promise(() => db.close()),
    ).pipe(
      Effect.tap((db) =>
        Effect.tryPromise({
          try: () => migratePostgres(db),
          catch: (cause) =>
            new PersistenceError({ operation: "migrate PostgreSQL", cause }),
        }),
      ),
    ),
  );
  return Layer.mergeAll(
    Layer.effect(
      InstructionalDraftStore,
      Effect.map(
        Database,
        (db) => new PostgresInstructionalDraftRepository(db.session, db),
      ),
    ),
    Layer.effect(
      CurriculumProgressionStore,
      Effect.map(
        Database,
        (db) => new PostgresCurriculumProgressionRepository(db),
      ),
    ),
    Layer.effect(
      FreeResponseStore,
      Effect.map(Database, (db) => new PostgresFreeResponseRepository(db)),
    ),
    Layer.effect(
      LearningSessionStore,
      Effect.map(
        Database,
        (db) => new PostgresLearningSessionRepository(db.session, db),
      ),
    ),
    Layer.effect(
      ToolLedger,
      Effect.map(Database, (db) => new PostgresGatewayLedger(db)),
    ),
    Layer.effect(
      Repository,
      Effect.map(
        Database,
        (db) => new PostgresIntelligenceRepository(db.session, db),
      ),
    ),
    Layer.effect(
      KnowledgeStore,
      Effect.map(
        Database,
        (db) => new PostgresKnowledgeRepository(db.session, db),
      ),
    ),
    Layer.effect(
      ResearchStore,
      Effect.map(
        Database,
        (db) => new PostgresResearchRepository(db.session, db),
      ),
    ),
  ).pipe(Layer.provide(database));
}
