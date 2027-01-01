import {
  RunDecision,
  type KnowledgePackage,
} from "@baymax/contracts/research-curation";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { PgSession } from "../../postgres/database.service.ts";
import { lessonDecisionRow } from "./lesson.validators.ts";
import { knowledgePackage } from "./curation.repository.ts";
import { runObjective } from "./objective-binding.repository.ts";
const conflict = (message: string) =>
  new ResearchError({ kind: "Conflict", message });

export async function lessonDecisions(
  db: PgSession,
  userId: string,
  runId: string,
): Promise<RunDecision[]> {
  const rows = lessonDecisionRow
    .array()
    .parse(
      await db.rows(
        "SELECT d.run_id,d.package_id,d.package_version,d.policy_version,d.definition FROM research_package_runs anchor JOIN research_lesson_decisions d ON d.user_id=anchor.user_id AND d.package_id=anchor.package_id AND d.package_version=anchor.package_version WHERE anchor.user_id=$1 AND anchor.run_id=$2 ORDER BY d.run_id",
        [userId, runId],
      ),
    );
  if (!rows.length) return [];
  const pkg = await knowledgePackage(db, userId, runId);
  if (
    !pkg ||
    rows.length !== pkg.researchRunIds.length ||
    rows.some(
      (r) =>
        r.package_id !== pkg.id ||
        r.package_version !== pkg.version ||
        !pkg.researchRunIds.includes(r.run_id),
    )
  )
    throw conflict("Lesson decision run set or package binding diverged");
  for (const row of rows) {
    const plan = await runObjective(db, userId, row.run_id);
    if (row.definition.planVersion !== (plan?.planVersion ?? "unassessed"))
      throw conflict("Lesson decision objective binding diverged");
  }
  const map = new Map(rows.map((r) => [r.run_id, r.definition]));
  return pkg.researchRunIds.flatMap((id) => {
    const d = map.get(id);
    return d ? [d] : [];
  });
}
export async function saveLessonDecisions(
  db: PgSession,
  value: KnowledgePackage,
  raw: readonly RunDecision[],
) {
  const decisions = RunDecision.array().min(1).max(20).parse(raw);
  const ids = new Set(decisions.map((d) => d.runId));
  if (
    ids.size !== decisions.length ||
    ids.size !== value.researchRunIds.length ||
    value.researchRunIds.some((id) => !ids.has(id)) ||
    new Set(decisions.map((d) => d.policyVersion)).size !== 1
  )
    throw conflict("Every package run requires one exact lesson decision");
  const first = value.researchRunIds[0];
  if (!first) throw conflict("Package has no run");
  const pkg = await knowledgePackage(db, value.userId, first);
  if (
    !pkg ||
    pkg.id !== value.id ||
    pkg.version !== value.version ||
    JSON.stringify(pkg) !== JSON.stringify(value)
  )
    throw conflict("Lesson package must be saved in the same transaction");
  for (const decision of decisions) {
    const plan = await runObjective(db, value.userId, decision.runId);
    if (decision.planVersion !== (plan?.planVersion ?? "unassessed"))
      throw conflict("Lesson decision objective is unbound");
    await db.execute(
      "INSERT INTO research_lesson_decisions(user_id,run_id,package_id,package_version,policy_version,definition) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
      [
        value.userId,
        decision.runId,
        value.id,
        value.version,
        decision.policyVersion,
        JSON.stringify(decision),
      ],
    );
  }
  const saved = await lessonDecisions(db, value.userId, first);
  if (
    JSON.stringify(saved) !==
    JSON.stringify(
      value.researchRunIds.flatMap((id) =>
        decisions.filter((d) => d.runId === id),
      ),
    )
  )
    throw conflict("Immutable lesson decision mismatch");
}
