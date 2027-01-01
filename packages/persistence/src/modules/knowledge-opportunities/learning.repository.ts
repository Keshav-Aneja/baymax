import type { PgSession } from "../../postgres/database.service.ts";
import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
import { decodePlan, decodePrerequisite } from "./learning.mappers.ts";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
export async function findLearningPlan(
  db: PgSession,
  userId: string,
  id: string,
): Promise<LearningPlan | undefined> {
  const row = await db.row(
    "SELECT definition FROM knowledge_learning_plans WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return row ? decodePlan.parse(row) : undefined;
}
export async function saveLearningPlan(
  db: PgSession,
  plan: LearningPlan,
): Promise<LearningPlan> {
  await db.execute(
    "INSERT INTO knowledge_learning_plans(id,user_id,profile_version,created_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
    [
      plan.id,
      plan.userId,
      plan.profileVersion,
      plan.createdAt,
      JSON.stringify(plan),
    ],
  );
  const saved = await findLearningPlan(db, plan.userId, plan.id);
  if (!saved)
    throw new OpportunityError({
      kind: "StorageFailure",
      message: "Learning plan was not persisted",
    });
  return saved;
}
export async function learningPlans(
  db: PgSession,
  userId: string,
): Promise<LearningPlan[]> {
  return decodePlan
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_learning_plans WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT 100",
        [userId],
      ),
    );
}
export async function prerequisites(
  db: PgSession,
  userId: string,
): Promise<Prerequisite[]> {
  return decodePrerequisite
    .array()
    .parse(
      await db.rows(
        "SELECT definition FROM knowledge_prerequisite WHERE user_id=$1 ORDER BY target_id,prerequisite_id",
        [userId],
      ),
    );
}
export async function savePrerequisite(
  db: PgSession,
  edge: Prerequisite,
): Promise<void> {
  await db.execute(
    "INSERT INTO knowledge_prerequisite(user_id,target_id,prerequisite_id,definition) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
    [
      edge.userId,
      edge.targetConceptId,
      edge.prerequisiteConceptId,
      JSON.stringify(edge),
    ],
  );
}
