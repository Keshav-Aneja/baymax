import { z } from "zod";
import { Criterion } from "../knowledge-opportunities/objectives";
const criterionId = z.string().regex(/^c[1-9][0-9]?$/);
const passageId = z.string().regex(/^p[1-8]$/);
const text = z.string().min(1).max(1200);
export const AdvisorCriterion = Criterion.pick({
  subject: true,
  relation: true,
  object: true,
  conditions: true,
})
  .extend({ id: criterionId })
  .strict();
export type AdvisorCriterion = z.infer<typeof AdvisorCriterion>;
export const AdvisorInput = z
  .discriminatedUnion("kind", [
    z
      .object({
        kind: z.literal("group"),
        criteria: AdvisorCriterion.array().min(1).max(32),
        maxGroups: z.number().int().min(1).max(8),
      })
      .strict(),
    z
      .object({
        kind: z.literal("rank"),
        criterion: AdvisorCriterion,
        role: z.enum([
          "definition",
          "comparison",
          "mechanism",
          "example",
          "application",
          "evidence",
          "limitation",
        ]),
        levelBand: z.enum(["accessible", "unknown", "specialist"]),
        candidates: z
          .object({ id: passageId, text })
          .strict()
          .array()
          .min(1)
          .max(8),
      })
      .strict(),
  ])
  .superRefine((input, ctx) => {
    const ids =
      input.kind === "group"
        ? input.criteria.map((c) => c.id)
        : input.candidates.map((c) => c.id);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate advisor input IDs",
      });
  });
export type AdvisorInput = z.infer<typeof AdvisorInput>;
export const AdvisorOutput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("group"),
      groups: z
        .object({ criterionIds: criterionId.array().min(1).max(32) })
        .strict()
        .array()
        .min(1)
        .max(8),
    })
    .strict(),
  z
    .object({
      kind: z.literal("rank"),
      items: z
        .object({
          id: passageId,
          fit: z.enum(["direct", "partial", "mention", "unrelated"]),
          level: z.enum(["accessible", "unknown", "specialist"]),
        })
        .strict()
        .array()
        .min(1)
        .max(8),
    })
    .strict(),
]);
export type AdvisorOutput = z.infer<typeof AdvisorOutput>;
export const AdvisorReason = z.enum([
  "disabled",
  "no-consent",
  "rights",
  "no-budget",
  "invalid",
  "timeout",
  "provider-failure",
  "interrupted",
  "stale",
  "no-improvement",
]);
export type AdvisorReason = z.infer<typeof AdvisorReason>;
export const AdvisorOutcome = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("accepted"), advice: AdvisorOutput }).strict(),
  z.object({ kind: z.literal("fallback"), reason: AdvisorReason }).strict(),
]);
export type AdvisorOutcome = z.infer<typeof AdvisorOutcome>;
