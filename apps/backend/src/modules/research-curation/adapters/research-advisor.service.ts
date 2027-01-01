import { Clock, Effect, Layer, Option, Ref } from "effect";
import { AgentClient, type AgentProviderConfig } from "@baymax/clients/agent";
import {
  AdvisorOutput,
  type AdvisorInput,
  type AdvisorOutcome,
  type AdvisorReason,
  type ResearchBudget,
} from "@baymax/contracts/research-curation";
import {
  ResearchAdvisor,
  type AdvisorMode,
  type AdvisorUsage,
} from "@baymax/research-curation-engine/research-advisor";
import { advisorMessages } from "./research-advisor.mappers.ts";
import {
  validateAdvisorInput,
  validateAdvisorOutput,
} from "./research-advisor.validators.ts";
import { reserveAdvisor } from "./research-advisor-budget.policy.ts";
export type OfflineAdvisorConfig = {
  mode: Exclude<AdvisorMode, "disabled">;
  consent: boolean;
  rights: "synthetic-original-v1" | "denied";
  configuredCap: boolean;
  experimentOnly: true;
  budget: ResearchBudget;
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>;
  approved: (input: AdvisorInput) => boolean;
  deadlineMs?: number;
};
const fallback = (reason: AdvisorReason): AdvisorOutcome => ({
  kind: "fallback",
  reason,
});
/** Explicit offline composition only. No production bootstrap wires a shared live client into it. */
export function offlineResearchAdvisorLayer(config: OfflineAdvisorConfig) {
  return Layer.effect(
    ResearchAdvisor,
    Effect.gen(function* () {
      const client = yield* AgentClient,
        state = yield* Ref.make<AdvisorUsage>({
          attempts: 0,
          reservedTokens: 0,
          reservedCostMicros: 0,
          elapsedMs: 0,
        });
      const memo = yield* Ref.make<
        { key: string; result: AdvisorOutcome } | undefined
      >(undefined);
      const correctMode = (i: AdvisorInput) =>
        config.mode === "placebo" ? i.kind === "rank" : i.kind === config.mode;
      return {
        mode: config.mode,
        eligible: (i) => correctMode(i) && config.approved(i),
        usage: () => Ref.get(state),
        policyFallback: (reason) =>
          Effect.gen(function* () {
            const result = fallback(reason);
            yield* Ref.update(state, (s) =>
              s.attempts && s.outcome?.kind === "accepted"
                ? { ...s, outcome: result }
                : s,
            );
            yield* Ref.update(memo, (m) =>
              m && m.result.kind === "accepted" ? { ...m, result } : m,
            );
          }),
        advise: (raw, current, immutableBinding) =>
          Effect.gen(function* () {
            const parsed = validateAdvisorInput(raw);
            if (!parsed.success || !correctMode(parsed.data))
              return fallback("invalid");
            const input = parsed.data;
            if (!config.consent) return fallback("no-consent");
            if (
              config.rights !== "synthetic-original-v1" ||
              !config.experimentOnly ||
              !config.approved(input)
            )
              return fallback("rights");
            if (!config.configuredCap) return fallback("disabled");
            if (!(yield* current)) return fallback("stale");
            const key = JSON.stringify([
                immutableBinding ?? "offline-fixture",
                input,
              ]),
              cached = yield* Ref.get(memo);
            if (cached?.key === key) return cached.result;
            const messages = advisorMessages(input),
              reserve = reserveAdvisor(messages, config.budget, config.pricing);
            if (!reserve) return fallback("no-budget");
            const won = yield* Ref.modify(state, (s) =>
              s.attempts > 0
                ? [false, s]
                : [
                    true,
                    {
                      attempts: 1,
                      reservedTokens: reserve.maxTokens,
                      reservedCostMicros: reserve.maxCostMicros,
                      elapsedMs: 0,
                    },
                  ],
            );
            if (!won) return fallback("interrupted");
            const start = yield* Clock.currentTimeMillis;
            const response = yield* client
              .generateStructured({
                messages,
                schema: AdvisorOutput,
                maxOutputTokens: reserve.maxOutputTokens,
              })
              .pipe(
                Effect.map((value) => validateAdvisorOutput(input, value)),
                Effect.catchAll((e) =>
                  Effect.succeed(
                    fallback(
                      e.kind === "invalid-output"
                        ? "invalid"
                        : "provider-failure",
                    ),
                  ),
                ),
                Effect.onInterrupt(() =>
                  Ref.update(state, (s) => ({
                    ...s,
                    outcome: fallback("interrupted"),
                  })),
                ),
                Effect.timeoutOption(
                  Math.min(10000, Math.max(1, config.deadlineMs ?? 10000)),
                ),
              );
            let result = Option.getOrElse(response, () => fallback("timeout"));
            if (!(yield* current)) result = fallback("stale");
            const elapsedMs = (yield* Clock.currentTimeMillis) - start;
            const classifications =
              result.kind === "accepted" && result.advice.kind === "rank"
                ? result.advice.items.reduce(
                    (counts, row) => {
                      counts.fit[row.fit]++;
                      counts.level[row.level]++;
                      return counts;
                    },
                    {
                      fit: { direct: 0, partial: 0, mention: 0, unrelated: 0 },
                      level: { accessible: 0, unknown: 0, specialist: 0 },
                    },
                  )
                : undefined;
            yield* Ref.update(state, (s) => ({
              ...s,
              elapsedMs,
              outcome: result,
              ...(classifications ? { classifications } : {}),
            }));
            yield* Ref.set(memo, { key, result });
            return result;
          }),
      };
    }),
  );
}
