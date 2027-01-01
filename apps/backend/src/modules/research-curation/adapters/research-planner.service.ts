import { Effect, Layer } from "effect";
import { AgentClient, type AgentProviderConfig } from "@baymax/clients/agent";
import {
  ResearchPlan,
  type ResearchBrief,
  type ResearchBudget,
} from "@baymax/contracts/research-curation";
import {
  ResearchPlanner,
  type PlannerReservation,
} from "@baymax/research-curation-engine/planner";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { reserveModel } from "./research-model-budget.policy.ts";
import { plannerMessages } from "./research-planner.mappers.ts";

export function researchPlannerLayer(
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>,
) {
  return Layer.effect(
    ResearchPlanner,
    Effect.map(AgentClient, (client) => ({
      reserve: (
        brief: ResearchBrief,
        budget: ResearchBudget,
      ): PlannerReservation | undefined => {
        return reserveModel(plannerMessages(brief), budget, pricing);
      },
      plan: (brief: ResearchBrief, reservation: PlannerReservation) =>
        client
          .generateStructured({
            messages: plannerMessages(brief),
            schema: ResearchPlan,
            maxOutputTokens: reservation.maxOutputTokens,
          })
          .pipe(
            Effect.mapError(
              () =>
                new ResearchError({
                  kind: "StorageFailure",
                  message: "Model plan unavailable",
                }),
            ),
          ),
    })),
  );
}
