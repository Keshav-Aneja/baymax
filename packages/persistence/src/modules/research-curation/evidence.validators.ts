import { z } from "zod";
import {
  EvidenceBundle,
  EvidencePassage,
  ResearchClaim,
  EvidenceReference,
  ClaimAssessment,
  KnowledgeAtom,
} from "@baymax/contracts/research-curation";
export const evidenceBundleRow = z.object({
  definition: EvidenceBundle.omit({
    passages: true,
    claims: true,
    references: true,
    assessments: true,
    atoms: true,
  }),
});
export const passageRow = z.object({ definition: EvidencePassage });
export const claimRow = z.object({ definition: ResearchClaim });
export const referenceRow = z.object({ definition: EvidenceReference });
export const assessmentRow = z.object({ definition: ClaimAssessment });
export const atomRow = z.object({ definition: KnowledgeAtom });
