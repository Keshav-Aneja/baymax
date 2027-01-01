import { Effect, Layer } from "effect";
import { AgentClient, type AgentProviderConfig } from "@baymax/clients/agent";
import {
  SynthesisAdvice,
  type EvidenceBundle,
  type ResearchBudget,
} from "@baymax/contracts/research-curation";
import { SynthesisAdvisor } from "@baymax/research-curation-engine/synthesis-advisor";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { PlannerReservation } from "@baymax/research-curation-engine/planner";
import { reserveModel } from "./research-model-budget.policy.ts";
import { synthesisMessages } from "./synthesis-advisor.mappers.ts";
export function synthesisAdvisorLayer(
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>,
) {
  return Layer.effect(
    SynthesisAdvisor,
    Effect.map(AgentClient, (client) => ({
      reserve: (bundle: EvidenceBundle, budget: ResearchBudget) =>
        reserveModel(synthesisMessages(bundle), budget, pricing),
      advise: (bundle: EvidenceBundle, reservation: PlannerReservation) =>
        client
          .generateStructured({
            messages: synthesisMessages(bundle),
            schema: SynthesisAdvice,
            maxOutputTokens: reservation.maxOutputTokens,
          })
          .pipe(
            Effect.mapError(
              () =>
                new ResearchError({
                  kind: "StorageFailure",
                  message: "Synthesis model unavailable",
                }),
            ),
          ),
    })),
  );
}
