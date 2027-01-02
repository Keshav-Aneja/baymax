import type { Curricula } from "@baymax/knowledge-opportunity-engine/curriculum-service";
import type { GithubDocumentAcquisition } from "@baymax/knowledge-opportunity-engine/github-document-acquisition";
import type { LearnerReader } from "@baymax/knowledge-opportunity-engine/learner-context";
import type { QueryAdvisor } from "@baymax/knowledge-opportunity-engine/query-advisor";
import { Effect, Either } from "effect";
import type { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import type {
  RoutingResearch,
  ResearchGateway,
  ScholarlyResearch,
  FullTextAcquisition,
  EmergingResearch,
  Sources,
  Discovery,
  SourceIntelligence,
  LearningPlanner,
  Exploration,
  OpportunityBank,
  Orchestration,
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
    | GithubDocumentAcquisition
    | RoutingResearch
    | ResearchGateway
    | ScholarlyResearch
    | FullTextAcquisition
    | EmergingResearch
    | Sources
    | Discovery
    | SourceIntelligence
    | LearningPlanner
    | Curricula
    | Exploration
    | OpportunityBank
    | Orchestration
    | LearnerReader
    | QueryAdvisor
  >,
): Promise<A> {
  return runtime.runPromise(Effect.either(program)).then((result) => {
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
}
