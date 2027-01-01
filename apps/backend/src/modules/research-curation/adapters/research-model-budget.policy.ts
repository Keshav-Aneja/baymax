import type { AgentMessage, AgentProviderConfig } from "@baymax/clients/agent";
import type { ResearchBudget } from "@baymax/contracts/research-curation";
import type { PlannerReservation } from "@baymax/research-curation-engine/planner";

export function reserveModel(
  messages: AgentMessage[],
  budget: ResearchBudget,
  pricing: NonNullable<AgentProviderConfig["researchPricing"]>,
): PlannerReservation | undefined {
  const promptBound = Buffer.byteLength(JSON.stringify(messages), "utf8") + 256;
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
}
