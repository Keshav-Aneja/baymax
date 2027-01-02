import { instructionalDraftSchema } from "../modules/learning-sessions/authoring.migration.ts";
import {
  curriculumProgressionSchema,
  curriculumProgressionSelectionSchema,
  freeResponseSchema,
} from "../modules/learning-sessions/progression.migration.ts";
import { curriculumSchema } from "../modules/knowledge-opportunities/curriculum.migration.ts";
import { verificationSchema } from "../modules/research-curation/verification.migration.ts";
import { routingSchema } from "../modules/tool-intelligence/routing.migration.ts";
import { emergingSchema } from "../modules/emerging/emerging.migration.ts";
import { acquisitionSchema } from "../modules/acquisition/acquisition.migration.ts";
import { scholarlySchema } from "../modules/scholarly/scholarly.migration.ts";
import { objectivesSchema } from "../modules/knowledge-opportunities/objectives.migration.ts";
import { investigatedVersionsSchema } from "../modules/research-curation/investigated-versions.migration.ts";
import { gatewaySchema } from "../modules/research-gateway/ledger.migration.ts";
import { orchestrationSchema } from "../modules/research-curation/orchestration.migration.ts";
import { memorySchema } from "../modules/research-curation/memory.migration.ts";
import { curationSchema } from "../modules/research-curation/curation.migration.ts";
import { gapSchema } from "../modules/research-curation/gaps.migration.ts";
import { synthesisSchema } from "../modules/research-curation/synthesis.migration.ts";
import { evidenceSchema } from "../modules/research-curation/evidence.migration.ts";
import { investigationSchema } from "../modules/research-curation/investigation.migration.ts";
import { researchSchema } from "../modules/research-curation/ranking.migration.ts";
import type { PostgresDatabase } from "./database.service.ts";
import { learnerSchema } from "../modules/user-preference-engine/postgres.migration.ts";
import { corpusSchema } from "../modules/knowledge-opportunities/postgres.migration.ts";
import { vectorSchema } from "../modules/knowledge-opportunities/embedding.migration.ts";

// Preserve existing immutable profile and document versions and all original keys.
// JSON snapshots are JSONB; PostgreSQL owns constraints, indexes and vector storage.

import { criterionGapsSchema } from "../modules/research-curation/criterion-gaps.migration.ts";

import { lessonSchema } from "../modules/research-curation/lesson.migration.ts";

import { learningSessionSchema } from "../modules/learning-sessions/session.migration.ts";

const migrations = [
  { version: 1, sql: learnerSchema },
  { version: 2, sql: corpusSchema },
  { version: 3, sql: vectorSchema },
  { version: 4, sql: researchSchema },
  { version: 5, sql: investigationSchema },
  { version: 6, sql: evidenceSchema },
  { version: 7, sql: synthesisSchema },
  { version: 8, sql: gapSchema },
  { version: 9, sql: curationSchema },
  { version: 10, sql: memorySchema },
  { version: 11, sql: orchestrationSchema },
  { version: 12, sql: gatewaySchema },
  { version: 13, sql: investigatedVersionsSchema },
  { version: 14, sql: objectivesSchema },
  { version: 15, sql: criterionGapsSchema },
  { version: 16, sql: lessonSchema },
  { version: 17, sql: learningSessionSchema },
  { version: 18, sql: scholarlySchema },
  { version: 19, sql: acquisitionSchema },
  { version: 20, sql: emergingSchema },
  { version: 21, sql: routingSchema },
  { version: 22, sql: verificationSchema },
  { version: 23, sql: curriculumSchema },
  { version: 24, sql: instructionalDraftSchema },
  { version: 25, sql: curriculumProgressionSchema },
  { version: 26, sql: freeResponseSchema },
  { version: 27, sql: curriculumProgressionSelectionSchema },
] as const;

export async function migratePostgres(
  database: PostgresDatabase,
): Promise<void> {
  await database.transaction(async (tx) => {
    // All app instances agree on the migration lock before creating anything.
    await tx.execute("SELECT pg_advisory_xact_lock(642818730)");
    await tx.execute(
      "CREATE TABLE IF NOT EXISTS baymax_schema_migrations(version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())",
    );
    for (const migration of migrations) {
      const existing = await tx.row(
        "SELECT version FROM baymax_schema_migrations WHERE version = $1",
        [migration.version],
      );
      if (existing !== undefined) continue;
      await tx.execute(migration.sql);
      await tx.execute(
        "INSERT INTO baymax_schema_migrations(version) VALUES($1)",
        [migration.version],
      );
    }
  });
}
