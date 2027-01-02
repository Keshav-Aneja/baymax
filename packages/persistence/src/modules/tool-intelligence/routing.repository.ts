import { z } from "zod";
import {
  RoutingPlan,
  RoutedRun,
} from "@baymax/contracts/knowledge-opportunities";
import type { PgSession } from "../../postgres/database.service.ts";
export async function savePlan(db: PgSession, plan: RoutingPlan) {
  await db.execute(
    "INSERT INTO research_routing_plans(user_id,id,created_at,definition) VALUES($1,$2,$3,$4)",
    [plan.userId, plan.id, plan.createdAt, JSON.stringify(plan)],
  );
}
export async function plan(db: PgSession, userId: string, id: string) {
  const result = await db.row(
    "SELECT definition FROM research_routing_plans WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return result
    ? z.object({ definition: RoutingPlan }).parse(result).definition
    : undefined;
}
export async function run(db: PgSession, userId: string, id: string) {
  const result = await db.row(
    "SELECT definition FROM research_routing_runs WHERE user_id=$1 AND id=$2",
    [userId, id],
  );
  return result
    ? z.object({ definition: RoutedRun }).parse(result).definition
    : undefined;
}
export async function storeRun(db: PgSession, input: RoutedRun) {
  await db.execute(
    "INSERT INTO research_routing_runs(user_id,id,plan_id,updated_at,definition) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,plan_id) DO NOTHING",
    [
      input.userId,
      input.id,
      input.planId,
      input.updatedAt,
      JSON.stringify(input),
    ],
  );
  return z
    .object({ definition: RoutedRun })
    .parse(
      await db.row(
        "SELECT definition FROM research_routing_runs WHERE user_id=$1 AND plan_id=$2",
        [input.userId, input.planId],
      ),
    ).definition;
}
export async function updateRun(db: PgSession, input: RoutedRun) {
  const count = await db.execute(
    "UPDATE research_routing_runs SET updated_at=$1,definition=$2 WHERE user_id=$3 AND id=$4 AND plan_id=$5",
    [
      input.updatedAt,
      JSON.stringify(input),
      input.userId,
      input.id,
      input.planId,
    ],
  );
  if (count !== 1) throw Error("Routing run not found");
}
export async function history(db: PgSession, userId: string, limit: number) {
  return z
    .array(z.object({ plan: RoutingPlan, run: RoutedRun }))
    .parse(
      await db.rows(
        "SELECT p.definition AS plan,r.definition AS run FROM research_routing_runs r JOIN research_routing_plans p ON p.user_id=r.user_id AND p.id=r.plan_id WHERE r.user_id=$1 ORDER BY r.updated_at DESC,r.id LIMIT $2",
        [userId, limit],
      ),
    );
}
