import type { EvidencePassage } from "@baymax/contracts/research-curation";
import type { AgentMessage } from "@baymax/clients/agent";
import { claimExtractorPrompt } from "./claim-extractor.prompt.ts";
export function extractionMessages(
  passages: EvidencePassage[],
): AgentMessage[] {
  const selected = passages
    .filter((p) => !p.quarantined && p.field === "description")
    .slice(0, 12);
  return [
    { role: "system", content: claimExtractorPrompt },
    {
      role: "user",
      content: JSON.stringify(
        selected.map((p) => ({
          passageId: p.id,
          text: p.text,
          field: p.field,
          documentType: p.documentType,
        })),
      ),
    },
  ];
}
