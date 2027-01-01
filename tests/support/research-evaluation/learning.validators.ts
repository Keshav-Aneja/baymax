import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";

export const Arm = z.enum([
  "seed",
  "seed-plus-leads",
  "seed-plus-advanced",
  "seed-plus-both",
  "warm-default",
  "cold-legacy",
  "cold-gateway",
]);
export type Arm = z.infer<typeof Arm>;
export const Disposition = z.enum([
  "no-opportunity",
  "no-run",
  "blocked",
  "partial",
  "ready",
  "failed",
]);
export type Disposition = z.infer<typeof Disposition>;
const text = z.string().trim().min(1);
const doc = z
  .object({ id: Id, title: text.max(500), text: text.max(8000) })
  .strict();
export const CaseInput = z
  .object({
    id: Id,
    topic: text.max(160),
    aliases: text.max(160).array().max(30),
    goal: text.max(500),
    seeds: doc.array().min(1).max(20),
    leads: z
      .object({ id: text, title: text.max(500) })
      .strict()
      .array()
      .max(10),
    papers: doc.extend({ id: text }).array().max(10),
  })
  .strict()
  .refine((x) => {
    const docs = [...x.seeds, ...x.leads, ...x.papers];
    return new Set(docs.map((d) => d.id)).size === docs.length;
  }, "Duplicate document key");
export type CaseInput = z.infer<typeof CaseInput>;
export const Span = z
  .object({
    source: Id,
    version: z.literal(1),
    field: z.literal("description"),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    exactText: text.max(1200),
  })
  .strict();
export const Rubric = z
  .object({
    id: Id,
    outcomes: z
      .object({
        id: Id,
        alternatives: Span.array().min(1).max(8).array().max(8),
      })
      .strict()
      .array()
      .min(1)
      .max(32),
  })
  .strict();
export type Rubric = z.infer<typeof Rubric>;

export function validateRubric(input: CaseInput, raw: unknown) {
  const rubric = Rubric.parse(raw);
  if (
    rubric.id !== input.id ||
    new Set(rubric.outcomes.map((o) => o.id)).size !== rubric.outcomes.length
  )
    throw new Error("Invalid rubric identity");
  for (const outcome of rubric.outcomes)
    for (const span of outcome.alternatives.flat()) {
      const source =
        input.seeds.find((s) => s.id === span.source) ??
        input.papers.find((_s, i) => span.source === "paper-" + i);
      if (
        !source ||
        span.end <= span.start ||
        span.end > source.text.length ||
        source.text.slice(span.start, span.end) !== span.exactText
      )
        throw new Error("Invalid source span");
    }
  return rubric;
}
