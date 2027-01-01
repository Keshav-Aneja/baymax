import { z } from "zod";
import type { PgSession } from "../../postgres/database.service.ts";
import { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import { ResearchRun } from "@baymax/contracts/research-curation";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { objectiveRow } from "../knowledge-opportunities/objectives.validators.ts";

const runRow = z.object({ definition: ResearchRun });
function verify(
  run: ResearchRun,
  plan: ObjectivePlan,
  userId: string,
  runId: string,
) {
  if (
    run.userId !== userId ||
    run.id !== runId ||
    run.profileVersion !== plan.profileVersion ||
    run.opportunity.learningIntentId !== plan.intentId
  )
    throw new ResearchError({
      kind: "Conflict",
      message: "Objective plan does not belong to the ranked run",
    });
}
export async function runObjective(
  db: PgSession,
  userId: string,
  runId: string,
) {
  const row = await db.row(
    "SELECT p.intent_id,p.plan_version,p.profile_version,p.definition,r.definition AS run_definition FROM research_run_objectives b JOIN knowledge_objective_plans p ON p.user_id=b.user_id AND p.intent_id=b.intent_id AND p.plan_version=b.plan_version JOIN research_runs r ON r.user_id=b.user_id AND r.id=b.run_id WHERE b.user_id=$1 AND b.run_id=$2",
    [userId, runId],
  );
  if (!row) return undefined;
  const plan = objectiveRow.parse(row).definition;
  const run = z
    .object({ run_definition: ResearchRun })
    .parse(row).run_definition;
  verify(run, plan, userId, runId);
  return plan;
}
export async function bindRunObjective(
  db: PgSession,
  userId: string,
  runId: string,
  raw: ObjectivePlan,
) {
  const plan = ObjectivePlan.parse(raw);
  const row = await db.row(
    "SELECT definition FROM research_runs WHERE user_id=$1 AND id=$2",
    [userId, runId],
  );
  if (!row)
    throw new ResearchError({
      kind: "NotFound",
      message: "Research run not found",
    });
  verify(runRow.parse(row).definition, plan, userId, runId);
  await db.execute(
    "INSERT INTO research_run_objectives(user_id,run_id,intent_id,plan_version) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
    [userId, runId, plan.intentId, plan.planVersion],
  );
  const saved = await runObjective(db, userId, runId);
  if (!saved || JSON.stringify(saved) !== JSON.stringify(plan))
    throw new ResearchError({
      kind: "Conflict",
      message: "Research run objective binding diverged",
    });
}
