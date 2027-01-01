import {
  LearningPlanRequest,
  PrerequisiteInput,
} from "@baymax/contracts/knowledge-opportunities";
export const validatePlanRequest = (value: unknown) =>
  LearningPlanRequest.parse(value);
export const validatePrerequisiteInput = (value: unknown) =>
  PrerequisiteInput.parse(value);
