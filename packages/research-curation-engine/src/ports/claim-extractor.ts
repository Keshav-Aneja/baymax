import { Context, Effect, Layer } from "effect";
import type {
  EvidencePassage,
  ExtractionOutput,
  ResearchBudget,
} from "@baymax/contracts/research-curation";
import type { PlannerReservation } from "./research-planner.ts";
import { ResearchError } from "../shared/errors.ts";
export class ClaimExtractor extends Context.Tag("@baymax/ClaimExtractor")<
  ClaimExtractor,
  {
    reserve(
      passages: EvidencePassage[],
      budget: ResearchBudget,
    ): PlannerReservation | undefined;
    extract(
      passages: EvidencePassage[],
      reservation: PlannerReservation,
    ): Effect.Effect<ExtractionOutput, ResearchError>;
  }
>() {}
export const noClaimExtractor = Layer.succeed(ClaimExtractor, {
  reserve: () => undefined,
  extract: () =>
    Effect.fail(
      new ResearchError({
        kind: "InvalidInput",
        message: "Claim extraction model not configured",
      }),
    ),
});
