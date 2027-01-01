import type {
  IntelligenceEvent,
  AssessmentQuestion,
} from "@baymax/contracts/user-preference-engine";
import type { ZodError } from "zod";
import type { validateAssessmentAnswerBody } from "./request.validators.ts";

export function toAssessmentAnswerEvent(
  body: ReturnType<typeof validateAssessmentAnswerBody>,
): Extract<IntelligenceEvent, { type: "assessment.answered" }> {
  return { ...body, type: "assessment.answered" };
}
export function toQuestionCreated(
  question: AssessmentQuestion,
): Pick<AssessmentQuestion, "id" | "conceptId"> {
  return { id: question.id, conceptId: question.conceptId };
}
export function toPreferenceCapabilities(modelAvailable: boolean) {
  return { modelAvailable };
}
export function toInvalidRequest(error: ZodError) {
  return {
    error: "Invalid request",
    issues: error.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
    })),
  };
}
