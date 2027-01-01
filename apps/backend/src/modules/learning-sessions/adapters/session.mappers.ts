import {
  PublicAssessmentQuestion,
  type AssessmentQuestion,
} from "@baymax/contracts/user-preference-engine";
export const publicQuestion = (q: AssessmentQuestion) =>
  PublicAssessmentQuestion.parse({
    id: q.id,
    conceptId: q.conceptId,
    prompt: q.prompt,
    options: q.options,
  });
