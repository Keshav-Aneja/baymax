import type {
  AssessmentQuestion,
  PublicAssessmentQuestion,
  AssessmentFeedback,
  AssessmentAnswerResponse,
  EventResult,
} from "@baymax/contracts/user-preference-engine";

export function toPublicQuestion(
  question: AssessmentQuestion,
): PublicAssessmentQuestion {
  const { id, conceptId, prompt, options } = question;
  return { id, conceptId, prompt, options };
}
export function toAssessmentAnswerResponse(
  result: EventResult,
  feedback: AssessmentFeedback,
): AssessmentAnswerResponse {
  return { ...result, feedback };
}
