import { z } from "zod";
import {
  LearningOffer,
  SessionView,
  SessionEventReceipt,
  ResultReceipt,
} from "@baymax/contracts/learning-sessions";
import { AssessmentAnswerResponse } from "@baymax/contracts/user-preference-engine";
export const validateCapability = (v: unknown) =>
  z.object({ enabled: z.boolean() }).strict().parse(v);
export const validateOffer = (v: unknown) => LearningOffer.parse(v);
export const validateSession = (v: unknown) => SessionView.parse(v);
export const validateSessionEvent = (v: unknown) =>
  SessionEventReceipt.parse(v);
export const validateResult = (v: unknown) => ResultReceipt.parse(v);
export const validateGrade = (v: unknown) => AssessmentAnswerResponse.parse(v);
