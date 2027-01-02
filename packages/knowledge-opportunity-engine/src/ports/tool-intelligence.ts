import { Context, type Effect } from "effect";
import type {
  CapabilityDescriptor,
  RoutingStep,
  RoutingStepResult,
  LocalResearchResult,
  RoutingPlan,
} from "@baymax/contracts/knowledge-opportunities";
import type { OpportunityError } from "../shared/errors.ts";
export interface RoutingExecutorService {
  capabilities(): Effect.Effect<
    readonly CapabilityDescriptor[],
    OpportunityError
  >;
  execute(
    userId: string,
    step: RoutingStep,
  ): Effect.Effect<RoutingStepResult, OpportunityError>;
  research(
    userId: string,
    plan: RoutingPlan,
  ): Effect.Effect<LocalResearchResult, OpportunityError>;
}
export class RoutingExecutor extends Context.Tag("@baymax/RoutingExecutor")<
  RoutingExecutor,
  RoutingExecutorService
>() {}
