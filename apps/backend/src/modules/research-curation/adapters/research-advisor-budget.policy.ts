import type { AgentMessage, AgentProviderConfig } from "@baymax/clients/agent";
import { ResearchBudget } from "@baymax/contracts/research-curation";
import { reserveModel } from "./research-model-budget.policy.ts";
export function reserveAdvisor(
  messages: AgentMessage[],
  budget: ResearchBudget,
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>,
) {
  if (
    !ResearchBudget.safeParse(budget).success ||
    budget.maxTokens <= 0 ||
    budget.maxCostMicros <= 0 ||
    ![pricing.inputMicrosPerMillion, pricing.outputMicrosPerMillion].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    return undefined;
  // Conservative fixed schema/wire allowance on top of the existing byte estimate.
  const extra = 1024;
  if (budget.maxTokens <= extra) return undefined;
  const overhead = Math.ceil(
    (extra * pricing.inputMicrosPerMillion) / 1_000_000,
  );
  if (overhead >= budget.maxCostMicros) return undefined;
  const base = reserveModel(
    messages,
    {
      ...budget,
      maxTokens: budget.maxTokens - extra,
      maxCostMicros: budget.maxCostMicros - overhead,
    },
    pricing,
  );
  return base
    ? {
        ...base,
        maxTokens: base.maxTokens + extra,
        maxCostMicros: base.maxCostMicros + overhead,
      }
    : undefined;
}
