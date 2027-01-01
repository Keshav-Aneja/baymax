import type {
  QuestionResult,
  ResearchQuestion,
  ResearchBrief,
} from "@baymax/contracts/research-curation";
import type { ResearchRepository } from "../../ports/repository.ts";
import {
  documentAllowance,
  nextQuestions,
  skippedQuestions,
} from "./investigation.policy.ts";
import {
  conflict,
  guarded,
  unresolved,
} from "./investigation-state.service.ts";
export async function reserveQuestionBatch(
  store: ResearchRepository,
  brief: ResearchBrief,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  let run = await guarded(store, userId, runId, leaseId, at);
  const results = await store.questionResults(userId, runId);
  for (const question of skippedQuestions(brief, results)) {
    const result = unresolved(run, question, "dependency-unresolved", at);
    await store.saveQuestionResult(result);
    results.push(result);
  }
  const ready = nextQuestions(brief, results).slice(0, 2);
  const work: {
    question: ResearchQuestion;
    result: QuestionResult;
  }[] = [];
  for (const question of ready) {
    const previous = results.find(
      (result) =>
        result.questionId === question.id && result.status === "investigating",
    );
    if (previous) {
      work.push({ question, result: previous });
      continue;
    }
    if (
      run.budget.maxIterations > 1 &&
      run.budget.maxIterations - run.usage.maxIterations === 1 &&
      results.some((result) => result.status === "retrieved")
    ) {
      await store.saveQuestionResult(
        unresolved(run, question, "reserved-for-follow-up", at),
      );
      continue;
    }
    const limit = documentAllowance(run);
    if (limit === 0 || run.usage.maxIterations >= run.budget.maxIterations) {
      await store.saveQuestionResult(
        unresolved(run, question, "budget-exhausted", at),
      );
      continue;
    }
    const result: QuestionResult = {
      userId,
      runId,
      questionId: question.id,
      status: "investigating",
      documentLimit: limit,
      documents: [],
      updatedAt: at,
    };
    await store.saveQuestionResult(result);
    const next = {
      ...run,
      usage: {
        ...run.usage,
        maxDocuments: run.usage.maxDocuments + limit,
        maxIterations: run.usage.maxIterations + 1,
      },
      updatedAt: at,
    };
    if (!(await store.updateRun(next, run.status)))
      throw conflict("Run changed");
    run = next;
    work.push({ question, result });
  }
  return work;
}
