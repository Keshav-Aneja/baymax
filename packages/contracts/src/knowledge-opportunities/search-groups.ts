import { z } from "zod";
import { Id } from "../user-preference-engine/identity";

const ids = (min: number, max: number) =>
  Id.array()
    .min(min)
    .max(max)
    .refine(
      (values) => new Set(values).size === values.length,
      "Duplicate IDs",
    );
const query = z.string().trim().min(1).max(300);

export const SearchGroup = z
  .object({
    id: Id,
    planVersion: Id,
    facetIds: ids(1, 8),
    criterionIds: ids(1, 32),
    purpose: z.enum([
      "foundation",
      "mechanism",
      "application",
      "evidence",
      "limitation",
    ]),
    primary: query,
    alternate: query.optional(),
    dependsOn: ids(0, 7),
  })
  .strict()
  .refine(
    (group) =>
      !group.dependsOn.includes(group.id) &&
      (group.alternate === undefined ||
        group.alternate.toLowerCase() !== group.primary.toLowerCase()),
    "Search group cannot depend on itself or repeat its primary query",
  );
export type SearchGroup = z.infer<typeof SearchGroup>;

import type { ObjectivePlan } from "./objectives";
/** Validate membership against the pinned private plan, not a later goal. */
export function validSearchGroups(
  plan: ObjectivePlan,
  groups: readonly SearchGroup[],
) {
  if (
    groups.length > 8 ||
    new Set(groups.map((g) => g.id)).size !== groups.length
  )
    return false;
  const normalize = (q: string) =>
    q
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const queries = groups
    .flatMap((g) => [g.primary, ...(g.alternate ? [g.alternate] : [])])
    .map(normalize);
  if (new Set(queries).size !== queries.length) return false;
  if (
    plan.planningState === "needs-clarification" &&
    groups.length > Math.min(2, Math.floor(plan.minutes / 3))
  )
    return false;
  const seen = new Set<string>();
  for (const group of groups) {
    if (
      group.planVersion !== plan.planVersion ||
      group.dependsOn.some((id) => !seen.has(id))
    )
      return false;
    const facets = plan.facets.filter(
      (f) =>
        group.facetIds.includes(f.id) &&
        (plan.sessionFacetIds.includes(f.id) ||
          (plan.planningState === "needs-clarification" &&
            f.role === "definition" &&
            f.clauseIds.every((id) => plan.pendingClauseIds.includes(id)) &&
            group.purpose === "foundation")),
    );
    if (
      facets.length !== group.facetIds.length ||
      group.criterionIds.some(
        (id) =>
          !facets.some((f) =>
            f.criteria.some(
              (c) =>
                c.id === id &&
                (plan.planningState !== "needs-clarification" ||
                  c.relation === "defines"),
            ),
          ),
      )
    )
      return false;
    seen.add(group.id);
  }
  return true;
}
