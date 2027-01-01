import { Effect, Option } from "effect";
import {
  learningPolicyVersion,
  type LearningTreatment,
} from "@baymax/contracts/learning-engine/treatment";
import type { ResearchRun } from "@baymax/contracts/research-curation";
import { ResearchLearningTreatment } from "../ports/learning-treatment.ts";
import type { ResearchRepository } from "../ports/repository.ts";
import { ResearchError } from "./errors.ts";

export const configuredTreatment = Effect.map(
  Effect.serviceOption(ResearchLearningTreatment),
  (value) => Option.getOrElse(value, () => "legacy" as const),
);

export async function treatmentMatches(
  store: ResearchRepository,
  run: ResearchRun,
  treatment: LearningTreatment,
) {
  const batch = await store.findBatch(run.userId, run.rankingBatchId);
  return batch?.batch.policyVersion === learningPolicyVersion(treatment);
}
export async function requireTreatment(
  store: ResearchRepository,
  run: ResearchRun,
  treatment: LearningTreatment,
) {
  if (!(await treatmentMatches(store, run, treatment)))
    throw new ResearchError({
      kind: "Conflict",
      message: "Research run is pinned to another or unavailable treatment",
    });
}
