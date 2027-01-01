import {
  LearningPlanRequest,
  PrerequisiteInput,
} from "@baymax/contracts/knowledge-opportunities";
export const validatePlanRequest = (value: unknown) =>
  LearningPlanRequest.parse(value);
export const validatePrerequisiteInput = (value: unknown) =>
  PrerequisiteInput.parse(value);
import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
export const validateObjectiveRequest = (raw: unknown) =>
  z.object({ planId: Id, intentId: Id }).strict().parse(raw);
