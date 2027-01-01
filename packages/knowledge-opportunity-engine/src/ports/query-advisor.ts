import { Context, Effect, Layer } from "effect";
import type {
  LearningIntent,
  QueryAdvice,
} from "@baymax/contracts/knowledge-opportunities";
import type { OpportunityError } from "../shared/errors.ts";
export interface QueryAdvisorService {
  readonly enabled: boolean;
  advise(
    intents: readonly LearningIntent[],
  ): Effect.Effect<QueryAdvice, OpportunityError>;
}
export class QueryAdvisor extends Context.Tag("@baymax/QueryAdvisor")<
  QueryAdvisor,
  QueryAdvisorService
>() {}
export const noQueryAdvisor = Layer.succeed(QueryAdvisor, {
  enabled: false,
  advise: () => Effect.succeed({ queries: [] }),
});
