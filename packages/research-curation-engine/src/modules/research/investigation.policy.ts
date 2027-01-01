import type { ResearchInput } from "../ranking/ranking.policy.ts";
import type {
  QuestionResult,
  ResearchBrief,
  ResearchQuestion,
  ResearchRun,
} from "@baymax/contracts/research-curation";

export function nextQuestions(
  brief: ResearchBrief,
  results: QuestionResult[],
): ResearchQuestion[] {
  const byId = new Map(results.map((result) => [result.questionId, result]));
  return brief.plan.questions.filter((question) => {
    const current = byId.get(question.id);
    return (
      (!current || current.status === "investigating") &&
      question.dependsOn.every((id) => byId.get(id)?.status === "retrieved")
    );
  });
}
export function skippedQuestions(
  brief: ResearchBrief,
  results: QuestionResult[],
): ResearchQuestion[] {
  const byId = new Map(results.map((result) => [result.questionId, result]));
  return brief.plan.questions.filter(
    (question) =>
      !byId.has(question.id) &&
      question.dependsOn.some((id) => {
        const status = byId.get(id)?.status;
        return status === "failed" || status === "unresolved";
      }),
  );
}
export function documentAllowance(run: ResearchRun) {
  return Math.max(
    0,
    Math.min(
      run.budget.maxDocuments - run.usage.maxDocuments,
      run.depth === "deep" ? 4 : 3,
    ),
  );
}

export function currentOpportunity(input: ResearchInput, run: ResearchRun) {
  if (
    input.context.profile.version !== run.profileVersion ||
    !input.eligibleIds.includes(run.opportunity.id)
  )
    return false;
  const current = input.opportunities.find(
    (item) => item.id === run.opportunity.id,
  );
  return (
    !!current &&
    run.opportunity.candidates.every((ref) =>
      current.candidates.some(
        (candidate) =>
          candidate.documentId === ref.documentId &&
          candidate.documentVersion === ref.documentVersion &&
          ref.sourceIds.every((id) => candidate.sourceIds.includes(id)),
      ),
    )
  );
}
