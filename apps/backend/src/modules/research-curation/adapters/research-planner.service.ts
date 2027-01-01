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
        // UTF-8 bytes plus framing is a conservative local token estimate, not provider billing.
        const promptBound =
          Buffer.byteLength(JSON.stringify(plannerMessages(brief)), "utf8") +
          256;
        const maxOutputTokens = Math.min(512, budget.maxTokens - promptBound);
        if (maxOutputTokens < 64) return undefined;
        const maxCostMicros = Math.ceil(
          (promptBound * pricing.inputMicrosPerMillion +
            maxOutputTokens * pricing.outputMicrosPerMillion) /
            1_000_000,
        );
        if (maxCostMicros > budget.maxCostMicros) return undefined;
        return {
          maxTokens: promptBound + maxOutputTokens,
          maxOutputTokens,
          maxCostMicros,
        };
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
