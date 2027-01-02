import { z } from "zod";
import {
  LessonCritique,
  LessonDraftContent,
} from "@baymax/contracts/learning-sessions/lesson-draft";

// The summary is display-only; the model verdict and every actionable finding
// remain mandatory and strictly validated. Some real providers omit or encode
// long summaries inconsistently, which must not invalidate a clear review.
export const LessonCritiqueResponse = LessonCritique.extend({
  summary: z.unknown().optional(),
}).transform((raw) => {
  const proposed =
    typeof raw.summary === "string"
      ? raw.summary
      : Array.isArray(raw.summary) &&
          raw.summary.every((item) => typeof item === "string")
        ? raw.summary.join("\n")
        : undefined;
  const summary = LessonCritique.shape.summary.safeParse(proposed);
  return {
    verdict: raw.verdict,
    findings: raw.findings,
    summary: summary.success
      ? summary.data
      : `Independent critic returned a ${raw.verdict} verdict and ${raw.findings.length} structured findings.`,
  };
});

// Some actual structured provider responses interpreted the prompt's phrase
// "optional code" as a sole optional:{code:{...}} wrapper. Normalize only
// that exact display-code wrapper, never an optional lab or arbitrary fields.
const labCodeWrapper = z
  .object({
    kind: z.literal("lab"),
    optional: z
      .object({
        code: z
          .object({
            language: z.enum([
              "python",
              "javascript",
              "typescript",
              "shell",
              "text",
            ]),
            source: z.string(),
          })
          .strict(),
      })
      .strict(),
  })
  .passthrough();

const blockEnvelope = z.object({ blocks: z.array(z.unknown()) }).passthrough();
export const LessonDraftResponse = z.preprocess((raw) => {
  const envelope = blockEnvelope.safeParse(raw);
  if (!envelope.success) return raw;
  return {
    ...envelope.data,
    blocks: envelope.data.blocks.map((block) => {
      const wrapped = labCodeWrapper.safeParse(block);
      if (!wrapped.success || Object.hasOwn(wrapped.data, "code")) return block;
      const { optional, ...rest } = wrapped.data;
      return { ...rest, code: optional.code };
    }),
  };
}, LessonDraftContent);
