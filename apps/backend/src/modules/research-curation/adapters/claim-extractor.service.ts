import { Effect, Layer } from "effect";
import { AgentClient, type AgentProviderConfig } from "@baymax/clients/agent";
import {
  ExtractionOutput,
  type EvidencePassage,
  type ResearchBudget,
} from "@baymax/contracts/research-curation";
import { ClaimExtractor } from "@baymax/research-curation-engine/extractor";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import type { PlannerReservation } from "@baymax/research-curation-engine/planner";
import { extractionMessages } from "./claim-extractor.mappers.ts";
import { reserveModel } from "./research-model-budget.policy.ts";
export function claimExtractorLayer(
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>,
) {
  return Layer.effect(
    ClaimExtractor,
    Effect.map(AgentClient, (client) => ({
      reserve: (passages: EvidencePassage[], budget: ResearchBudget) =>
        reserveModel(extractionMessages(passages), budget, pricing),
      extract: (passages: EvidencePassage[], reservation: PlannerReservation) =>
        client
          .generateStructured({
            messages: extractionMessages(passages),
            schema: ExtractionOutput,
            maxOutputTokens: reservation.maxOutputTokens,
          })
          .pipe(
            Effect.mapError(
              () =>
                new ResearchError({
                  kind: "StorageFailure",
                  message: "Claim extraction model unavailable",
                }),
            ),
          ),
    })),
  );
}
