import { z } from "zod";
export const ReviewConflict = z.object({
  key: z.string(),
  topicId: z.string(),
  kind: z.enum([
    "explicit-behaviour-conflict",
    "mixed-evidence",
    "goal-excluded",
  ]),
  message: z.string(),
  evidenceIds: z.array(z.string()),
  signalKey: z.string().optional(),
});
export const ConsolidationReport = z.object({
  at: z.string().datetime({ offset: true }),
  basedOnVersion: z.number().int().nonnegative(),
  summary: z.string(),
  staleInferencesRemoved: z.array(z.string()),
  expiredFocusRemoved: z.array(z.string()),
  interestChanges: z.array(z.string()),
  goalChanges: z.array(z.string()),
  conflicts: z.array(ReviewConflict),
  evidenceIds: z.array(z.string()),
});
export type ConsolidationReport = z.infer<typeof ConsolidationReport>;
