import type { PgSession } from "../../postgres/database.service.ts";
import {
  SearchGroup,
  validSearchGroups,
} from "@baymax/contracts/knowledge-opportunities";
import { CriterionAction } from "@baymax/contracts/research-curation";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { runObjective } from "./objective-binding.repository.ts";
import {
  criterionActionRow,
  searchGroupRow,
} from "./criterion-gaps.validators.ts";
const conflict = (message: string) =>
  new ResearchError({ kind: "Conflict", message });

export async function searchGroups(
  db: PgSession,
  userId: string,
  runId: string,
) {
  const groups = searchGroupRow
    .array()
    .parse(
      await db.rows(
        "SELECT group_id,definition FROM research_search_groups WHERE user_id=$1 AND run_id=$2 ORDER BY ordinal",
        [userId, runId],
      ),
    )
    .map((r) => r.definition);
  if (groups.length) {
    const plan = await runObjective(db, userId, runId);
    if (!plan || !validSearchGroups(plan, groups))
      throw conflict("Search groups diverge from immutable objective");
  }
  return groups;
}
export async function saveSearchGroups(
  db: PgSession,
  userId: string,
  runId: string,
  raw: readonly SearchGroup[],
) {
  const groups = SearchGroup.array().max(8).parse(raw);
  const plan = await runObjective(db, userId, runId);
  if (!plan || !validSearchGroups(plan, groups))
    throw conflict("Invalid search groups for run objective");
  const previous = await searchGroups(db, userId, runId);
  if (previous.length) {
    if (JSON.stringify(previous) !== JSON.stringify(groups))
      throw conflict("Search group snapshot cannot change");
    return;
  }
  for (const [ordinal, g] of groups.entries())
    await db.execute(
      "INSERT INTO research_search_groups(user_id,run_id,group_id,ordinal,definition) VALUES($1,$2,$3,$4,$5)",
      [userId, runId, g.id, ordinal, JSON.stringify(g)],
    );
}
export async function criterionActions(
  db: PgSession,
  userId: string,
  runId: string,
) {
  const actions = criterionActionRow
    .array()
    .parse(
      await db.rows(
        "SELECT gap_id,criterion_id,action_key,ordinal,definition FROM research_criterion_actions WHERE user_id=$1 AND run_id=$2 ORDER BY ordinal",
        [userId, runId],
      ),
    )
    .map((r) => r.definition);
  const groups = actions.length ? await searchGroups(db, userId, runId) : [];
  if (
    actions.some(
      (a) =>
        !groups.some(
          (g) =>
            g.id === a.groupId &&
            g.planVersion === a.planVersion &&
            g.criterionIds.includes(a.criterionId),
        ),
    )
  )
    throw conflict("Action references an unknown criterion");
  return actions;
}
export async function saveCriterionAction(
  db: PgSession,
  userId: string,
  runId: string,
  raw: CriterionAction,
) {
  const action = CriterionAction.parse(raw);
  const plan = await runObjective(db, userId, runId);
  if (
    !plan ||
    !plan.facets.some(
      (f) =>
        plan.sessionFacetIds.includes(f.id) &&
        f.criteria.some((c) => c.id === action.criterionId),
    )
  )
    throw conflict(
      "Criterion action must target a promised facet, not a provisional hint",
    );
  const groups = await searchGroups(db, userId, runId);
  if (
    !groups.some(
      (g) =>
        g.id === action.groupId &&
        g.planVersion === action.planVersion &&
        g.criterionIds.includes(action.criterionId) &&
        (action.strategy === "observation"
          ? g.primary === action.query || g.alternate === action.query
          : (action.strategy === "primary" ? g.primary : g.alternate) ===
            action.query),
    )
  )
    throw conflict("Unknown criterion action scope");
  const actions = await criterionActions(db, userId, runId);
  const previous = actions.find((a) => a.gapId === action.gapId);
  if (action.observation) {
    if (
      action.observation.ownerId !== userId ||
      action.observation.runId !== runId ||
      actions.some(
        (item) =>
          item.strategy === "observation" && item.gapId !== action.gapId,
      ) ||
      !actions.some(
        (item) =>
          item.criterionId === action.criterionId &&
          item.strategy !== "observation" &&
          item.status === "settled" &&
          item.gain === 0 &&
          item.stopDetail === "zero-criterion-gain",
      )
    )
      throw conflict(
        "Observation repair is not bound to an observed local gap",
      );
  }
  if (previous) {
    const immutable = (a: CriterionAction) =>
      JSON.stringify([
        a.gapId,
        a.ordinal,
        a.groupId,
        a.planVersion,
        a.criterionId,
        a.actionKey,
        a.strategy,
        a.observation,
        a.query,
        a.visitedVersions,
        a.before,
      ]);
    if (
      immutable(previous) !== immutable(action) ||
      (previous.status === "settled" &&
        JSON.stringify(previous) !== JSON.stringify(action))
    )
      throw conflict("Criterion action cannot be rewritten");
    if (JSON.stringify(previous) === JSON.stringify(action)) return;
    await db.execute(
      "UPDATE research_criterion_actions SET definition=$4 WHERE user_id=$1 AND run_id=$2 AND gap_id=$3",
      [userId, runId, action.gapId, JSON.stringify(action)],
    );
    return;
  }
  if (action.status !== "reserved")
    throw conflict("Cannot settle unreserved criterion action");
  await db.execute(
    "INSERT INTO research_criterion_actions(user_id,run_id,gap_id,criterion_id,action_key,ordinal,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [
      userId,
      runId,
      action.gapId,
      action.criterionId,
      action.actionKey,
      action.ordinal,
      JSON.stringify(action),
    ],
  );
}
