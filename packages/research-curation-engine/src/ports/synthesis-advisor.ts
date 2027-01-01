import { Context, Effect, Layer } from "effect";
import type {
  ResearchBudget,
  EvidenceBundle,
  SynthesisAdvice,
} from "@baymax/contracts/research-curation";
import type { PlannerReservation } from "./research-planner.ts";
import { ResearchError } from "../shared/errors.ts";
export class SynthesisAdvisor extends Context.Tag("@baymax/SynthesisAdvisor")<
  SynthesisAdvisor,
  {
    reserve(
      bundle: EvidenceBundle,
      budget: ResearchBudget,
    ): PlannerReservation | undefined;
    advise(
      bundle: EvidenceBundle,
      reservation: PlannerReservation,
    ): Effect.Effect<SynthesisAdvice, ResearchError>;
  }
>() {}
export const noSynthesisAdvisor = Layer.succeed(SynthesisAdvisor, {
  reserve: () => undefined,
  advise: () =>
    Effect.fail(
      new ResearchError({
        kind: "InvalidInput",
        message: "Synthesis model is not configured",
      }),
    ),
});
