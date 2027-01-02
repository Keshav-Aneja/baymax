import { z } from "zod";
import { LessonCritique } from "@baymax/contracts/learning-sessions/lesson-draft";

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
