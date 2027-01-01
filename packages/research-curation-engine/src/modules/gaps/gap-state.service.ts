import type { ResearchRepository } from "../../ports/repository.ts";
import { conflict, missing } from "../research/investigation-state.service.ts";
export async function guardGapRun(
  store: ResearchRepository,
  userId: string,
  runId: string,
  leaseId: string,
  at: string,
) {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  if (
    run.status !== "checking_gaps" ||
    !(await store.ownsLease(userId, runId, leaseId, at))
  )
    throw conflict("Gap resolution stopped or lease expired");
  return run;
}
