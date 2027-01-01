import { z } from "zod";
export const ExplorationFeedback = z.enum([
  "interesting",
  "not-interesting",
  "skip",
  "reset",
]);
export const ExplorationHistory = z.object({
  topicId: z.string(),
  rating: ExplorationFeedback,
  feedbackCount: z.number().int().positive(),
  evidenceIds: z.array(z.string()),
  updatedAt: z.string().datetime({ offset: true }),
});
export const ExplorationLink = z.object({
  fromTopicId: z.string(),
  toTopicId: z.string(),
  reason: z.string().min(1).max(300),
  evidenceIds: z.array(z.string()),
});
export const ExplorationBudget = z.object({
  percent: z.number().int().min(0).max(40),
  editionSize: z.number().int().min(1).max(50),
  evidenceIds: z.array(z.string()),
});
export const ExplorationCandidate = z.object({
  topicId: z.string(),
  label: z.string(),
  anchorTopicId: z.string(),
  relationship: z.enum([
    "parent",
    "child",
    "sibling",
    "related",
    "label-overlap",
  ]),
  reason: z.string(),
  score: z.number(),
  evidenceIds: z.array(z.string()),
});
export type ExplorationCandidate = z.infer<typeof ExplorationCandidate>;
