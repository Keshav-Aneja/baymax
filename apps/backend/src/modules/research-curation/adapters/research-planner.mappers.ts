import type { ResearchBrief } from "@baymax/contracts/research-curation";
import type { AgentMessage } from "@baymax/clients/agent";
import { researchPlannerPrompt } from "./research-planner.prompt.ts";
export function plannerMessages(brief: ResearchBrief): AgentMessage[] {
  return [
    { role: "system", content: researchPlannerPrompt },
    {
      role: "user",
      content: JSON.stringify({
        objective: brief.objective,
        targetConceptIds: brief.targetConceptIds,
        depth: brief.depth,
      }),
    },
  ];
}
