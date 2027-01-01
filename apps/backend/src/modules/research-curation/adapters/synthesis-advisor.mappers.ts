import type { EvidenceBundle } from "@baymax/contracts/research-curation";
import type { AgentMessage } from "@baymax/clients/agent";
import { synthesisAdvisorPrompt } from "./synthesis-advisor.prompt.ts";
export function synthesisMessages(bundle: EvidenceBundle): AgentMessage[] {
  return [
    { role: "system", content: synthesisAdvisorPrompt },
    {
      role: "user",
      content: JSON.stringify(
        bundle.claims.slice(0, 12).map((claim) => ({
          id: claim.id,
          statement: claim.statement,
          kind: claim.kind,
          status: bundle.assessments.find((a) => a.claimId === claim.id)
            ?.status,
        })),
      ),
    },
  ];
}
