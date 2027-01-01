import {
  AdvisorInput,
  type AdvisorCriterion,
  type AdvisorInput as Input,
} from "@baymax/contracts/research-curation";
import type { Criterion } from "@baymax/contracts/knowledge-opportunities";
import type { AgentMessage } from "@baymax/clients/agent";
import { groupPrompt, rankPrompt } from "./research-advisor.prompt.ts";
export function projectedCriterion(
  value: Criterion,
  id: string,
): AdvisorCriterion {
  return {
    id,
    subject: value.subject,
    relation: value.relation,
    ...(value.object === undefined ? {} : { object: value.object }),
    conditions: value.conditions,
  };
}
export function advisorMessages(raw: Input): AgentMessage[] {
  const input = AdvisorInput.parse(raw);
  return [
    {
      role: "system",
      content: input.kind === "group" ? groupPrompt : rankPrompt,
    },
    { role: "user", content: JSON.stringify(input) },
  ];
}
