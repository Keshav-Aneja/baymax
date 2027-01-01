import { z } from "zod";
import {
  LearnerContext,
  Evidence,
  TopicInput,
  EventResult,
  CompactContext,
  Proposal,
  PublicAssessmentQuestion,
  AssessmentAnswerResponse,
  ProfileVersion,
  PreferenceCapabilities,
} from "@baymax/contracts/user-preference-engine";

const errorSchema = z.object({ error: z.string() });
const versions = ProfileVersion.array();
const questions = PublicAssessmentQuestion.array();
export const validateContext = (value: unknown) => LearnerContext.parse(value);
export const validateTopics = (value: unknown) =>
  TopicInput.array().parse(value);
export const validateEvidence = (value: unknown) =>
  Evidence.array().parse(value);
export const validateVersions = (value: unknown) => versions.parse(value);
export const validateEventResult = (value: unknown) => EventResult.parse(value);
export const validateCompactContext = (value: unknown) =>
  CompactContext.parse(value);
export const validateProposal = (value: unknown) => Proposal.parse(value);
export const validateQuestions = (value: unknown) => questions.parse(value);
export const validateAnswer = (value: unknown) =>
  AssessmentAnswerResponse.parse(value);
export const validateCapabilities = (value: unknown) =>
  PreferenceCapabilities.parse(value);
export const validateApiError = (value: unknown) =>
  errorSchema.safeParse(value);
