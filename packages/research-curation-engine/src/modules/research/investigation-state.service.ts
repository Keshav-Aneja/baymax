import type {
  Investigation,
  QuestionResult,
  ResearchQuestion,
  ResearchRun,
  ResearchStatus,
} from "@baymax/contracts/research-curation";
import type { ResearchRepository } from "../../ports/repository.ts";
import { ResearchError } from "../../shared/errors.ts";
import { canTransition } from "../runs/run.policy.ts";
export const conflict = (message: string) =>
  new ResearchError({ kind: "Conflict", message });
export const missing = () =>
  new ResearchError({ kind: "NotFound", message: "Research run not found" });
export function isExecutable(status: ResearchStatus) {
  return (
    status === "pending" || status === "planning" || status === "retrieving"
  );
}
export async function load(
  store: ResearchRepository,
  userId: string,
  runId: string,
): Promise<Investigation> {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  const brief = await store.brief(userId, runId);
  const results = await store.questionResults(userId, runId);
  return { run, ...(brief ? { brief } : {}), results };
}
export async function move(
  store: ResearchRepository,
  run: ResearchRun,
  status: ResearchStatus,
  at: string,
) {
  if (run.status === status) return run;
  if (!canTransition(run.status, status))
    throw conflict("Run cannot change to " + status);
  const next = { ...run, status, updatedAt: at };
  if (!(await store.updateRun(next, run.status))) throw conflict("Run changed");
  return next;
}
export async function guarded(
  store: ResearchRepository,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  if (
    !(await store.ownsLease(userId, runId, leaseId, at)) ||
    !isExecutable(run.status)
  )
    throw conflict("Research lease expired or run stopped");
  return run;
}
export function unresolved(
  run: ResearchRun,
  question: ResearchQuestion,
  reason: string,
  at: string,
): QuestionResult {
  return {
    userId: run.userId,
    runId: run.id,
    questionId: question.id,
    status: "unresolved",
    documentLimit: 0,
    documents: [],
    reason,
    updatedAt: at,
  };
}
