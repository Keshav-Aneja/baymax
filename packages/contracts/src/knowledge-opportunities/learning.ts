import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";

export const LearningMode = z.enum([
  "mastery",
  "awareness",
  "exploration",
  "practical",
  "revision",
]);
export type LearningMode = z.infer<typeof LearningMode>;
export const LearningIntent = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  mode: LearningMode,
  objective: z.string().min(1).max(1500),
  topicIds: z.array(Id).min(1),
  prerequisiteConceptIds: z.array(Id),
  knownConceptIds: z.array(Id),
  targetConceptIds: z.array(Id),
  researchQuestions: z.array(z.string().min(1)).min(1).max(4),
  query: z.string().min(1).max(500),
  difficulty: Depth,
  estimatedMinutes: z.number().int().positive(),
  reason: z.string().min(1),
  evidenceIds: z.array(Id),
});
export type LearningIntent = z.infer<typeof LearningIntent>;
export const LearningPlanRequest = z
  .object({
    maxMinutes: z.number().int().min(1).max(180).optional(),
    maxIntents: z.number().int().min(1).max(20).default(5),
  })
  .strict();
export type LearningPlanRequest = z.infer<typeof LearningPlanRequest>;
export const LearningPlan = z.object({
  id: Id,
  userId: Id,
  profileVersion: z.number().int().nonnegative(),
  createdAt: IsoTime,
  budgetMinutes: z.number().int().positive(),
  intents: LearningIntent.array(),
  deferred: z.array(
    z.object({
      topicId: Id,
      reason: z.enum(["budget", "blocked-prerequisite", "unmet-prerequisite"]),
    }),
  ),
});
export type LearningPlan = z.infer<typeof LearningPlan>;
export const PrerequisiteInput = z
  .object({ targetConceptId: Id, prerequisiteConceptId: Id })
  .strict();
export type PrerequisiteInput = z.infer<typeof PrerequisiteInput>;
export const Prerequisite = PrerequisiteInput.extend({
  userId: Id,
  confirmedAt: IsoTime,
});
export type Prerequisite = z.infer<typeof Prerequisite>;
