import { createHash } from "node:crypto";
import { Effect, Layer } from "effect";
import { AgentClient, type AgentProviderConfig } from "@baymax/clients/agent";
import { SemanticDecisions } from "@baymax/contracts/research-curation";
import { VerificationModel } from "@baymax/research-curation-engine/verification";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { verificationMessages } from "./verification.mappers.ts";
import { reserveModel } from "./research-model-budget.policy.ts";
export function verificationModelLayer(model: AgentProviderConfig) {
  return Layer.effect(
    VerificationModel,
    Effect.map(AgentClient, (client) => ({
      identity: createHash("sha256")
        .update(
          JSON.stringify([
            model.baseUrl,
            model.protocol ?? "openai",
            model.model,
          ]),
        )
        .digest("hex"),
      reserve: (pairs, budget) =>
        model.researchPricing
          ? reserveModel(
              verificationMessages(pairs),
              budget,
              model.researchPricing,
            )
          : undefined,
      assess: (pairs, reservation) =>
        client
          .generateStructured({
            messages: verificationMessages(pairs),
            schema: SemanticDecisions,
            maxOutputTokens: reservation.maxOutputTokens,
          })
          .pipe(
            Effect.mapError(
              () =>
                new ResearchError({
                  kind: "StorageFailure",
                  message: "Semantic verification model unavailable",
                }),
            ),
          ),
    })),
  );
}
