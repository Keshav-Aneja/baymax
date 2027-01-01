import type { DatabaseSync } from "node:sqlite";
import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
import { decodePlan, decodePrerequisite } from "./learning.mappers.ts";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
export function findLearningPlan(
  db: DatabaseSync,
  userId: string,
  id: string,
): LearningPlan | undefined {
  const row = db
    .prepare(
      "SELECT definition FROM knowledge_learning_plans WHERE user_id=? AND id=?",
    )
    .get(userId, id);
  return row ? decodePlan.parse(row) : undefined;
}
export function saveLearningPlan(
  db: DatabaseSync,
  plan: LearningPlan,
): LearningPlan {
  db.prepare(
    "INSERT OR IGNORE INTO knowledge_learning_plans(id,user_id,profile_version,created_at,definition) VALUES(?,?,?,?,?)",
  ).run(
    plan.id,
    plan.userId,
    plan.profileVersion,
    plan.createdAt,
    JSON.stringify(plan),
  );
  const saved = findLearningPlan(db, plan.userId, plan.id);
  if (!saved)
    throw new OpportunityError({
      kind: "StorageFailure",
      message: "Learning plan was not persisted",
    });
  return saved;
}
export function learningPlans(
  db: DatabaseSync,
  userId: string,
): LearningPlan[] {
  return decodePlan
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_learning_plans WHERE user_id=? ORDER BY created_at DESC,id LIMIT 100",
        )
        .all(userId),
    );
}
export function prerequisites(
  db: DatabaseSync,
  userId: string,
): Prerequisite[] {
  return decodePrerequisite
    .array()
    .parse(
      db
        .prepare(
          "SELECT definition FROM knowledge_prerequisite WHERE user_id=? ORDER BY target_id,prerequisite_id",
        )
        .all(userId),
    );
}
export function savePrerequisite(db: DatabaseSync, edge: Prerequisite): void {
  db.prepare(
    "INSERT OR IGNORE INTO knowledge_prerequisite(user_id,target_id,prerequisite_id,definition) VALUES(?,?,?,?)",
  ).run(
    edge.userId,
    edge.targetConceptId,
    edge.prerequisiteConceptId,
    JSON.stringify(edge),
  );
}
