import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";
import { LearningMode } from "./learning";

const text = (max: number) => z.string().trim().min(1).max(max);
const ids = (max: number, min = 0) =>
  Id.array()
    .min(min)
    .max(max)
    .refine((value) => new Set(value).size === value.length, "Duplicate ID");

export const ObjectiveRole = z.enum([
  "definition",
  "mechanism",
  "example",
  "evidence",
  "limitation",
  "application",
  "comparison",
]);
export const CriterionRelation = z.enum([
  "defines",
  "part-of",
  "causes",
  "constrains",
  "distinguishes",
  "illustrates",
  "observes",
  "supports-inference",
  "applies",
  "qualifies",
]);
export const Criterion = z
  .object({
    id: Id,
    requirement: text(500),
    subject: text(160),
    relation: CriterionRelation,
    object: text(160).optional(),
    conditions: text(200).array().max(4),
    evidenceKind: z.enum([
      "explanation",
      "worked-example",
      "observation",
      "scoped-result",
    ]),
  })
  .strict();
export type Criterion = z.infer<typeof Criterion>;
export const ObjectiveFacet = z
  .object({
    id: Id,
    outcome: text(500),
    role: ObjectiveRole,
    priority: z.enum(["essential", "extension"]),
    clauseIds: ids(16, 1),
    criteria: Criterion.array().min(1).max(4),
    afterFacetIds: ids(7),
    confirmedPrerequisiteConceptIds: ids(20),
    targetConceptIds: ids(20),
  })
  .strict();
export type ObjectiveFacet = z.infer<typeof ObjectiveFacet>;
export const ObjectiveClause = z
  .object({
    id: Id,
    text: text(1500),
    source: z.enum(["goal", "review", "focus", "interest", "bridge"]),
  })
  .strict();
export type ObjectiveClause = z.infer<typeof ObjectiveClause>;

export const ObjectivePlan = z
  .object({
    objectiveId: Id,
    intentId: Id,
    planVersion: Id,
    policyVersion: Id,
    profileVersion: z.number().int().nonnegative(),
    mode: LearningMode,
    learnerDepth: Depth.or(z.literal("unknown")),
    priorEvidenceIds: ids(1000),
    clauses: ObjectiveClause.array().min(1).max(16),
    facets: ObjectiveFacet.array().max(8),
    sessionFacetIds: ids(8),
    pendingClauseIds: ids(16),
    minutes: z.number().int().min(1).max(180),
    planningState: z.enum(["assessable", "needs-clarification"]),
  })
  .strict()
  .superRefine((plan, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    const clauses = new Set(plan.clauses.map((c) => c.id));
    const facets = new Map(plan.facets.map((f) => [f.id, f]));
    const criteria = plan.facets.flatMap((f) => f.criteria.map((c) => c.id));
    if (
      clauses.size !== plan.clauses.length ||
      facets.size !== plan.facets.length ||
      new Set(criteria).size !== criteria.length
    )
      issue("Duplicate clause, facet or criterion");
    const pending = new Set(plan.pendingClauseIds);
    const mapped = new Set(plan.facets.flatMap((f) => f.clauseIds));
    if (
      [...pending, ...mapped].some((id) => !clauses.has(id)) ||
      [...clauses].some((id) => !pending.has(id) && !mapped.has(id))
    )
      issue("Every original clause must be represented or pending");
    const validateOrder = (all: readonly string[]) => {
      const done = new Set<string>();
      for (const id of all) {
        const f = facets.get(id);
        if (!f || f.afterFacetIds.some((dep) => !done.has(dep))) return false;
        done.add(id);
      }
      return true;
    };
    if (!validateOrder(plan.facets.map((f) => f.id)))
      issue("Facet graph has a missing, cyclic or unordered dependency");
    if (!validateOrder(plan.sessionFacetIds))
      issue("Session is not dependency closed");
    if (
      plan.planningState === "assessable" &&
      !plan.sessionFacetIds.some(
        (id) => facets.get(id)?.priority === "essential",
      )
    )
      issue("Assessable promise requires an essential facet");
  });
export type ObjectivePlan = z.infer<typeof ObjectivePlan>;
