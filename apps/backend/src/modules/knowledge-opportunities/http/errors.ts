import { Effect, Either } from "effect";
import type { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import type {
  Sources,
  Discovery,
  SourceIntelligence,
  LearningPlanner,
  Exploration,
  OpportunityBank,
} from "@baymax/knowledge-opportunity-engine/services";
import type { AppRuntime } from "../../../bootstrap/runtime.ts";

export const opportunityStatus: Record<OpportunityError["kind"], number> = {
  InvalidInput: 400,
  NotFound: 404,
  Conflict: 409,
  AcquisitionFailed: 502,
  StorageFailure: 500,
};
export function runKnowledge<A>(
  runtime: AppRuntime,
  program: Effect.Effect<
    A,
    OpportunityError,
    | Sources
    | Discovery
    | SourceIntelligence
    | LearningPlanner
    | Exploration
    | OpportunityBank
  >,
): Promise<A> {
  return runtime.runPromise(Effect.either(program)).then((result) => {
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
}
