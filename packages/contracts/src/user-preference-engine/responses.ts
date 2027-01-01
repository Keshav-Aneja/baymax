import { z } from "zod";
import { AssessmentQuestion } from "./knowledge";
import { EventResult } from "./evidence";
import { Id } from "./identity";

export const PublicAssessmentQuestion = AssessmentQuestion.innerType().pick({
  id: true,
  conceptId: true,
  prompt: true,
  options: true,
});
export type PublicAssessmentQuestion = z.infer<typeof PublicAssessmentQuestion>;
export const AssessmentFeedback = z.object({
  correct: z.boolean(),
  explanation: z.string(),
  misconception: z.string().nullable(),
});
export type AssessmentFeedback = z.infer<typeof AssessmentFeedback>;
export const AssessmentAnswerResponse = EventResult.extend({
  feedback: AssessmentFeedback,
});
export type AssessmentAnswerResponse = z.infer<typeof AssessmentAnswerResponse>;
export const ProfileVersion = z.object({
  version: z.number().int().nonnegative(),
  eventId: Id.nullable(),
});
export type ProfileVersion = z.infer<typeof ProfileVersion>;
export const PreferenceCapabilities = z.object({ modelAvailable: z.boolean() });
export type PreferenceCapabilities = z.infer<typeof PreferenceCapabilities>;
