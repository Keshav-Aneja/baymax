import { z } from "zod";
import { Id } from "../user-preference-engine/identity";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const description = z.string().trim().min(5).max(600);
const claimType = z.enum([
  "mechanism",
  "procedure",
  "limitation",
  "source-reported",
]);
const ids = Id.array()
  .min(1)
  .max(8)
  .refine((values) => new Set(values).size === values.length);
const modelQuote = z
  .object({
    evidenceId: Id,
    // No trim or normalization: every character is checked against the excerpt.
    quote: z
      .string()
      .min(5)
      .max(1200)
      .refine((v) => v.trim().length >= 5),
  })
  .strict();
export const SourceFactExtraction = z
  .object({
    facts: z
      .object({
        statement: description,
        kind: claimType,
        criterionIds: ids,
        quotes: modelQuote.array().min(1).max(5),
      })
      .strict()
      .array()
      .min(1)
      .max(10),
    gaps: z
      .object({ criterionId: Id, reason: description })
      .strict()
      .array()
      .max(8),
  })
  .strict();
export type SourceFactExtraction = z.infer<typeof SourceFactExtraction>;
export const SourceFact = z
  .object({
    id: Id,
    statement: description,
    kind: claimType,
    criterionIds: ids,
    quotes: modelQuote
      .extend({
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
      })
      .refine((q) => q.end - q.start === q.quote.length)
      .array()
      .min(1)
      .max(5),
  })
  .strict();
export type SourceFact = z.infer<typeof SourceFact>;
export const SourceFactReview = z
  .object({
    decisions: z
      .object({
        claimId: Id,
        verdict: z.enum(["entailed", "unsupported", "contradicted"]),
        reason: description,
      })
      .strict()
      .array()
      .min(1)
      .max(10),
    omissions: z
      .object({ criterionId: Id, reason: description })
      .strict()
      .array()
      .max(8),
    gapDecisions: z
      .object({
        gapIndex: z.number().int().min(0).max(7),
        verdict: z.enum([
          "technical-gap",
          "expected-observation",
          "confirmed-requirement",
          "not-essential",
        ]),
        reason: description,
      })
      .strict()
      .array()
      .max(8)
      .default([]),
  })
  .strict();
export type SourceFactReview = z.infer<typeof SourceFactReview>;
/** Private advisory artifact, not learning evidence, source authority, or approval. */
export const SourceFactBrief = z
  .object({
    policyVersion: z.literal("source-fact-brief-v1"),
    packetDigest: hash,
    facts: SourceFact.array().min(1).max(10),
    gaps: SourceFactExtraction.shape.gaps,
    review: SourceFactReview,
  })
  .strict()
  .superRefine((brief, ctx) => {
    const ids = new Set(brief.facts.map((f) => f.id));
    const reviewed = new Set(brief.review.decisions.map((d) => d.claimId));
    const gapIndexes = new Set(
      brief.review.gapDecisions.map((d) => d.gapIndex),
    );
    if (
      gapIndexes.size !== brief.review.gapDecisions.length ||
      gapIndexes.size !== brief.gaps.length ||
      brief.review.gapDecisions.some(
        (d) => d.gapIndex >= brief.gaps.length || d.verdict === "technical-gap",
      ) ||
      ids.size !== brief.facts.length ||
      reviewed.size !== brief.review.decisions.length ||
      reviewed.size !== ids.size ||
      brief.review.decisions.some(
        (d) => !ids.has(d.claimId) || d.verdict !== "entailed",
      ) ||
      brief.review.omissions.length
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Every unique fact must pass independent review without essential omissions",
      });
  });
export type SourceFactBrief = z.infer<typeof SourceFactBrief>;
export type SourceFactBriefResult =
  | { readonly kind: "ready"; readonly brief: SourceFactBrief }
  | {
      readonly kind: "blocked";
      readonly stage: "input" | "extraction" | "quote-integrity" | "entailment";
      readonly reason: string;
      readonly facts?: SourceFact[];
      readonly gaps?: SourceFactExtraction["gaps"];
      readonly review?: SourceFactReview;
    };
