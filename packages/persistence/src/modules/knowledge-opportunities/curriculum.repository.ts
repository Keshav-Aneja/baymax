import type { PgSession } from "../../postgres/database.service.ts";
import type {
  CurriculumConfirmation,
  CurriculumDayBinding,
  CurriculumDraft,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import {
  confirmationRow,
  dayBindingRow,
  draftRow,
  profileVersionRow,
  revisionRow,
} from "./curriculum.validators.ts";

export async function saveDraft(
  db: PgSession,
  userId: string,
  value: CurriculumDraft,
) {
  await db.execute(
    "INSERT INTO learning_curriculum_drafts(user_id,id,curriculum_id,profile_version,expected_revision,definition) VALUES($1,$2,$3,$4,$5,$6)",
    [
      userId,
      value.id,
      value.curriculumId,
      value.profileVersion,
      value.expectedRevision,
      JSON.stringify(value),
    ],
  );
}
export async function draft(db: PgSession, userId: string, draftId: string) {
  const row = await db.row(
    "SELECT definition FROM learning_curriculum_drafts WHERE user_id=$1 AND id=$2",
    [userId, draftId],
  );
  return row ? draftRow.parse(row).definition : undefined;
}
export async function revision(
  db: PgSession,
  userId: string,
  id: string,
  version?: number,
) {
  const row =
    version === undefined
      ? await db.row(
          "SELECT r.definition FROM learning_curricula c JOIN learning_curriculum_revisions r ON r.user_id=c.user_id AND r.curriculum_id=c.curriculum_id AND r.revision=c.current_revision WHERE c.user_id=$1 AND c.curriculum_id=$2",
          [userId, id],
        )
      : await db.row(
          "SELECT definition FROM learning_curriculum_revisions WHERE user_id=$1 AND curriculum_id=$2 AND revision=$3",
          [userId, id, version],
        );
  return row ? revisionRow.parse(row).definition : undefined;
}
export async function list(db: PgSession, userId: string) {
  return revisionRow
    .array()
    .parse(
      await db.rows(
        "SELECT r.definition FROM learning_curricula c JOIN learning_curriculum_revisions r ON r.user_id=c.user_id AND r.curriculum_id=c.curriculum_id AND r.revision=c.current_revision WHERE c.user_id=$1 ORDER BY r.definition->>'confirmedAt' DESC,c.curriculum_id LIMIT 100",
        [userId],
      ),
    )
    .map((row) => row.definition);
}
export async function confirmation(db: PgSession, userId: string, key: string) {
  const row = await db.row(
    "SELECT k.request,r.definition FROM learning_curriculum_confirmations k JOIN learning_curriculum_revisions r ON r.user_id=k.user_id AND r.curriculum_id=k.curriculum_id AND r.revision=k.revision WHERE k.user_id=$1 AND k.idempotency_key=$2",
    [userId, key],
  );
  if (!row) return undefined;
  const result = confirmationRow.parse(row);
  return { input: result.request, revision: result.definition };
}
// Caller supplies the existing transaction-bound KnowledgeRepository; no external calls.
export async function saveRevision(
  db: PgSession,
  userId: string,
  value: CurriculumRevision,
  input: CurriculumConfirmation,
) {
  await db.execute(
    "INSERT INTO learning_curriculum_revisions(user_id,curriculum_id,revision,draft_id,learning_plan_id,intent_id,objective_version,definition) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      userId,
      value.curriculumId,
      value.revision,
      value.draft.id,
      value.binding.learningPlanId,
      value.binding.intentId,
      value.binding.objective.planVersion,
      JSON.stringify(value),
    ],
  );
  const count =
    value.revision === 1
      ? await db.execute(
          "INSERT INTO learning_curricula(user_id,curriculum_id,current_revision) VALUES($1,$2,1) ON CONFLICT DO NOTHING",
          [userId, value.curriculumId],
        )
      : await db.execute(
          "UPDATE learning_curricula SET current_revision=$3 WHERE user_id=$1 AND curriculum_id=$2 AND current_revision=$4",
          [userId, value.curriculumId, value.revision, value.revision - 1],
        );
  if (count !== 1)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Curriculum changed during confirmation",
    });
  await db.execute(
    "INSERT INTO learning_curriculum_confirmations(user_id,idempotency_key,curriculum_id,revision,request) VALUES($1,$2,$3,$4,$5)",
    [
      userId,
      input.idempotencyKey,
      value.curriculumId,
      value.revision,
      JSON.stringify(input),
    ],
  );
}
export async function assertProfile(
  db: PgSession,
  userId: string,
  version: number,
) {
  // Coordinate with the learner transaction lock to ensure a confirmation
  // cannot race a profile revision after validation.
  await db.execute("SELECT pg_advisory_xact_lock(642818731)");
  const row = await db.row(
    "SELECT version FROM profile_versions WHERE user_id=$1 ORDER BY version DESC LIMIT 1",
    [userId],
  );
  if (!row || profileVersionRow.parse(row).version !== version)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Learner profile changed; regenerate the curriculum draft",
    });
}

export async function dayBinding(
  db: PgSession,
  userId: string,
  curriculumId: string,
  revision: number,
  ordinal: number,
) {
  const row = await db.row(
    "SELECT definition FROM learning_curriculum_day_bindings WHERE user_id=$1 AND curriculum_id=$2 AND revision=$3 AND ordinal=$4",
    [userId, curriculumId, revision, ordinal],
  );
  return row ? dayBindingRow.parse(row).definition : undefined;
}
export async function saveDayBinding(
  db: PgSession,
  userId: string,
  curriculumId: string,
  revision: number,
  binding: CurriculumDayBinding,
) {
  await db.execute(
    "INSERT INTO learning_curriculum_day_bindings(user_id,curriculum_id,revision,ordinal,learning_plan_id,intent_id,objective_version,definition) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      userId,
      curriculumId,
      revision,
      binding.ordinal,
      binding.learningPlanId,
      binding.intentId,
      binding.objective.planVersion,
      JSON.stringify(binding),
    ],
  );
}
