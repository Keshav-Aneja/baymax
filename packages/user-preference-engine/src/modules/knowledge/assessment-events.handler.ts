import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";

import { type AssessmentQuestion } from "@baymax/contracts/user-preference-engine";
import { KnowledgeEvaluator, grade } from "./knowledge.policy.ts";

export async function assessmentFeedback(
  repository: IntelligenceRepository,
  userId: string,
  questionId: string,
  choiceIndex: number,
) {
  const question = await repository.question(userId, questionId);
  if (choiceIndex >= question.options.length)
    throw new DomainError({
      kind: "InvalidInput",
      message: "Invalid answer option",
    });
  return grade(question, choiceIndex);
}
export async function registerQuestion(
  repository: IntelligenceRepository,
  userId: string,
  question: AssessmentQuestion,
): Promise<AssessmentQuestion> {
  const topic = await repository.findTopic(question.conceptId);
  if (topic?.kind !== "concept")
    throw new DomainError({
      kind: "InvalidInput",
      message: "Assessments require a canonical concept",
    });
  return repository.addQuestion(userId, question);
}
export async function applyAssessment(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<IntelligenceEvent, { type: "assessment.answered" }>,
  at: string,
): Promise<void> {
  await assessmentFeedback(
    repository,
    profile.userId,
    event.questionId,
    event.choiceIndex,
  );
  const questions = new Map(
    (await repository.questions(profile.userId)).map((question) => [
      question.id,
      question,
    ]),
  );
  const getQuestion = (id: string) => {
    const question = questions.get(id);
    if (!question)
      throw new DomainError({
        kind: "NotFound",
        message: "Assessment question not found",
      });
    return question;
  };
  const records = (
    await repository.history(profile.userId, "assessment.answered")
  ).flatMap((item) =>
    item.event.type === "assessment.answered"
      ? [
          {
            event: item.event,
            question: getQuestion(item.event.questionId),
            recordedAt: item.recordedAt,
          },
        ]
      : [],
  );
  records.push({
    event,
    question: getQuestion(event.questionId),
    recordedAt: at,
  });
  profile.knowledge = new KnowledgeEvaluator().evaluate(records);
}
