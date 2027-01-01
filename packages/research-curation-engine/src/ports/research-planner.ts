import { Context, Effect, Layer } from "effect";
import type {
  ResearchBrief,
  ResearchBudget,
  ResearchPlan,
} from "@baymax/contracts/research-curation";
import { ResearchError } from "../shared/errors.ts";
export interface PlannerReservation {
  maxTokens: number;
  maxCostMicros: number;
  maxOutputTokens: number;
}
export class ResearchPlanner extends Context.Tag("@baymax/ResearchPlanner")<
  ResearchPlanner,
  {
    reserve(
      brief: ResearchBrief,
      budget: ResearchBudget,
    ): PlannerReservation | undefined;
    plan(
      brief: ResearchBrief,
      reservation: PlannerReservation,
    ): Effect.Effect<ResearchPlan, ResearchError>;
  }
>() {}
export const noResearchPlanner = Layer.succeed(ResearchPlanner, {
  reserve: () => undefined,
  plan: () =>
    Effect.fail(
      new ResearchError({
        kind: "InvalidInput",
        message: "Research model is not configured",
      }),
    ),
});
