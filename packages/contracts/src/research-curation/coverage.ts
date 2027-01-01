import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
const ids = (max: number, min = 0) =>
  Id.array()
    .min(min)
    .max(max)
    .refine((v) => new Set(v).size === v.length, "Duplicate ID");
export const GapReason = z.enum([
  "no-access",
  "no-match",
  "inadequate-support",
  "conflict",
  "prerequisite",
  "time",
  "level",
  "no-run",
  "unparsed",
  "unassessed",
  "no-check",
]);
export type GapReason = z.infer<typeof GapReason>;
export const CriterionLink = z
  .object({
    criterionId: Id,
    claimId: Id,
    atomId: Id,
    referenceIds: ids(50, 1),
    basis: z.enum(["validated-rule", "reviewed"]),
    basisVersion: Id,
  })
  .strict();
export type CriterionLink = z.infer<typeof CriterionLink>;
export const CriterionResult = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing"), reason: GapReason }).strict(),
  z
    .object({ state: z.literal("uncertain"), candidateClaimIds: ids(100) })
    .strict(),
  z
    .object({
      state: z.literal("supported"),
      links: CriterionLink.array().min(1).max(50),
    })
    .strict(),
  z
    .object({ state: z.literal("conflicted"), opposingClaimIds: ids(100, 1) })
    .strict(),
]);
export type CriterionResult = z.infer<typeof CriterionResult>;
export const FacetState = z.enum([
  "missing",
  "partial",
  "supported",
  "uncertain",
  "conflicted",
]);
export const Coverage = z
  .object({
    planVersion: Id,
    stage: z.enum(["research", "delivery"]),
    facets: z
      .object({
        facetId: Id,
        state: FacetState,
        results: z
          .object({ criterionId: Id, result: CriterionResult })
          .strict()
          .array()
          .min(1)
          .max(4),
      })
      .strict()
      .array()
      .max(8),
  })
  .strict()
  .superRefine((value, ctx) => {
    const ids = value.facets.map((f) => f.facetId);
    const criteria = value.facets.flatMap((f) =>
      f.results.map((r) => r.criterionId),
    );
    if (
      new Set(ids).size !== ids.length ||
      new Set(criteria).size !== criteria.length
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate coverage IDs",
      });
    for (const f of value.facets) {
      const states = f.results.map((r) => r.result.state);
      const state =
        states.includes("conflicted") ||
        f.results.some(
          (r) => r.result.state === "missing" && r.result.reason === "conflict",
        )
          ? "conflicted"
          : states.every((x) => x === "supported")
            ? "supported"
            : states.includes("supported")
              ? "partial"
              : states.includes("uncertain")
                ? "uncertain"
                : "missing";
      if (f.state !== state)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Facet state disagrees with criterion support",
        });
      for (const r of f.results)
        if (
          r.result.state === "supported" &&
          r.result.links.some((l) => l.criterionId !== r.criterionId)
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Cross-criterion link",
          });
    }
  });
export type Coverage = z.infer<typeof Coverage>;
export const ShadowVerdict = z
  .object({
    planVersion: Id,
    runId: Id.optional(),
    research: Coverage,
    delivery: Coverage,
    status: z.enum(["complete", "incomplete", "unassessed"]),
    reasons: GapReason.array().max(32),
    pendingClauseIds: ids(16),
  })
  .strict();
export type ShadowVerdict = z.infer<typeof ShadowVerdict>;
