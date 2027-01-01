import { z } from "zod";
import {
  AssessmentQuestion,
  EventInput,
  Id,
  IsoTime,
  TopicInput,
} from "@baymax/contracts/user-preference-engine";

const interpretBody = z
  .object({
    input: z.string().trim().min(1).max(4000),
    useModel: z.boolean().default(false),
  })
  .strict();
const answerBody = z
  .object({
    id: Id,
    occurredAt: IsoTime,
    questionId: Id,
    choiceIndex: z.number().int().min(0).max(5),
  })
  .strict();
const evidenceQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
const evidenceParams = z.object({ id: Id });
const contextQuery = z.object({
  version: z.coerce.number().int().nonnegative().optional(),
});
const compactQuery = contextQuery.extend({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
const topicQuery = z.object({ q: z.string().min(1).max(1000) });

export const validateInterpretBody = (value: unknown) =>
  interpretBody.parse(value);
export const validateAssessmentAnswerBody = (value: unknown) =>
  answerBody.parse(value);
export const validateAssessmentQuestionBody = (value: unknown) =>
  AssessmentQuestion.parse(value);
export const validateEventBody = (value: unknown) => EventInput.parse(value);
export const validateEvidenceQuery = (value: unknown) =>
  evidenceQuery.parse(value);
export const validateEvidenceParams = (value: unknown) =>
  evidenceParams.parse(value);
export const validateContextQuery = (value: unknown) =>
  contextQuery.parse(value);
export const validateCompactQuery = (value: unknown) =>
  compactQuery.parse(value);
export const validateTopicBody = (value: unknown) => TopicInput.parse(value);
export const validateTopicQuery = (value: unknown) => topicQuery.parse(value);
