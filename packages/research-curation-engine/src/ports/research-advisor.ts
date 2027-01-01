import { Context, Effect, Layer } from "effect";
import type {
  AdvisorInput,
  AdvisorOutcome,
} from "@baymax/contracts/research-curation";
export type AdvisorMode = "disabled" | "group" | "rank" | "placebo";
export type AdvisorUsage = {
  attempts: number;
  reservedTokens: number;
  reservedCostMicros: number;
  elapsedMs: number;
  outcome?: AdvisorOutcome;
  classifications?: {
    fit: Record<"direct" | "partial" | "mention" | "unrelated", number>;
    level: Record<"accessible" | "unknown" | "specialist", number>;
  };
};
export interface AdvisorService {
  mode: AdvisorMode;
  eligible: (input: AdvisorInput) => boolean;
  advise: (
    input: AdvisorInput,
    current: Effect.Effect<boolean>,
    immutableBinding?: string,
  ) => Effect.Effect<AdvisorOutcome>;
  policyFallback: (
    reason: "invalid" | "no-improvement" | "stale",
  ) => Effect.Effect<void>;
  usage: () => Effect.Effect<AdvisorUsage>;
}
export class ResearchAdvisor extends Context.Tag("@baymax/ResearchAdvisor")<
  ResearchAdvisor,
  AdvisorService
>() {}
export const noResearchAdvisor = Layer.succeed(ResearchAdvisor, {
  mode: "disabled",
  eligible: () => false,
  advise: () => Effect.succeed({ kind: "fallback", reason: "disabled" }),
  policyFallback: () => Effect.void,
  usage: () =>
    Effect.succeed({
      attempts: 0,
      reservedTokens: 0,
      reservedCostMicros: 0,
      elapsedMs: 0,
    }),
});
