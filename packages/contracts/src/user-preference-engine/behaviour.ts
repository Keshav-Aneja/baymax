import { z } from "zod";
import { Format, SourceKind } from "./preferences";
export const InteractionAction = z.enum([
  "opened",
  "completed",
  "saved",
  "skipped",
  "useful",
  "not-useful",
  "too-basic",
  "too-advanced",
]);
export const InteractionMetadata = z
  .object({
    source: z
      .object({ name: z.string().trim().min(1).max(160), kind: SourceKind })
      .strict()
      .optional(),
    format: Format.optional(),
    scope: z.enum(["enduring", "temporary"]).optional(),
  })
  .strict();
export const BehaviourDimension = z.enum([
  "topic",
  "source",
  "format",
  "depth",
]);
export const BehaviourSignal = z.object({
  dimension: BehaviourDimension,
  key: z.string(),
  label: z.string(),
  strength: z.number().min(-1).max(1),
  confidence: z.number().min(0).max(1),
  samples: z.number().int().nonnegative(),
  recommendation: z.enum([
    "prefer",
    "deprioritize",
    "advanced",
    "introductory",
    "observe",
  ]),
  evidenceIds: z.array(z.string()),
  updatedAt: z.string().datetime({ offset: true }),
});
export const BehaviourCorrection = z.object({
  dimension: BehaviourDimension,
  key: z.string(),
  ignored: z.boolean(),
  evidenceIds: z.array(z.string()),
  updatedAt: z.string().datetime({ offset: true }),
});
export type BehaviourSignal = z.infer<typeof BehaviourSignal>;
export type BehaviourCorrection = z.infer<typeof BehaviourCorrection>;
