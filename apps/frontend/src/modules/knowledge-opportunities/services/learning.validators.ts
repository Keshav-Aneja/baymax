import { LearningPlan } from "@baymax/contracts/knowledge-opportunities";
export const validateLearningPlan = (input: unknown) =>
  LearningPlan.parse(input);
