import type { PgSession } from "../../postgres/database.service.ts";
import { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { objectiveRow } from "./objectives.validators.ts";
import { findLearningPlan } from "./learning.repository.ts";

export async function objectivePlans(
  db: PgSession,
  userId: string,
  intentIds: readonly string[],
) {
  if (!intentIds.length) return [];
  return objectiveRow
    .array()
    .parse(
      await db.rows(
        "SELECT intent_id,plan_version,profile_version,definition FROM knowledge_objective_plans WHERE user_id=$1 AND intent_id IN (SELECT jsonb_array_elements_text($2::jsonb)) ORDER BY intent_id",
        [userId, JSON.stringify([...new Set(intentIds)])],
      ),
    )
    .map((row) => row.definition);
}
export async function saveObjectivePlan(
  db: PgSession,
  userId: string,
  learningPlanId: string,
  raw: ObjectivePlan,
) {
  const plan = ObjectivePlan.parse(raw);
  const learning = await findLearningPlan(db, userId, learningPlanId);
  if (
    !learning ||
    learning.profileVersion !== plan.profileVersion ||
    !learning.intents.some((intent) => intent.id === plan.intentId)
  )
    throw new OpportunityError({
      kind: "Conflict",
      message: "Objective snapshot is outside the learning plan",
    });
  await db.execute(
    "INSERT INTO knowledge_objective_plans(user_id,intent_id,plan_version,learning_plan_id,profile_version,definition) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
    [
      userId,
      plan.intentId,
      plan.planVersion,
      learningPlanId,
      plan.profileVersion,
      JSON.stringify(plan),
    ],
  );
  const saved = (await objectivePlans(db, userId, [plan.intentId]))[0];
  if (!saved || JSON.stringify(saved) !== JSON.stringify(plan))
    throw new OpportunityError({
      kind: "Conflict",
      message: "Immutable objective snapshot diverged",
    });
  return saved;
}

export async function objectivePlanByVersion(
  db: PgSession,
  userId: string,
  planVersion: string,
) {
  const rows = objectiveRow
    .array()
    .parse(
      await db.rows(
        "SELECT intent_id,plan_version,profile_version,definition FROM knowledge_objective_plans WHERE user_id=$1 AND plan_version=$2",
        [userId, planVersion],
      ),
    );
  if (rows.length > 1)
    throw new OpportunityError({
      kind: "Conflict",
      message: "Objective revision is ambiguous",
    });
  return rows[0]?.definition;
}
