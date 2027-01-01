import type {
  ClaimAssessment,
  EvidenceReference,
  KnowledgeAtom,
  ResearchClaim,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import { sourceCoverageGap } from "./coverage-gap.policy.ts";
import { contentLevel } from "./teaching-level.policy.ts";
import { evidenceId } from "./passages.policy.ts";
function atomType(statement: string): KnowledgeAtom["type"] {
  if (/\b(?:trade.?off|however|cost|exchange)\b/i.test(statement))
    return "trade-off";
  if (/\b(?:failure|fails|deadlock|risk)\b/i.test(statement))
    return "failure-mode";
  if (/\b(?:use|apply|application)\b/i.test(statement)) return "application";
  if (/\b(?:connects|relates|relationship)\b/i.test(statement))
    return "relationship";
  if (/\b(?:using|through|mechanism|because|works)\b/i.test(statement))
    return "mechanism";
  return "concept";
}
export function atomFor(
  run: ResearchRun,
  claim: ResearchClaim,
  assessment: ClaimAssessment,
  references: EvidenceReference[],
  prerequisiteConceptIds: string[],
  at: string,
  contentDifficulty = false,
): KnowledgeAtom | undefined {
  if (
    assessment.status !== "supported" ||
    claim.kind !== "factual" ||
    sourceCoverageGap(claim.statement)
  )
    return undefined;
  const support = references.filter((ref) => ref.relationship === "supports");
  if (!support.length) return undefined;
  const level = contentDifficulty ? contentLevel(claim.statement) : undefined;
  return {
    id: evidenceId("atom", [claim.id, 1]),
    version: 1,
    type: atomType(claim.statement),
    title: claim.statement.slice(0, 200),
    canonicalExplanation: "The source reports: " + claim.statement,
    conceptIds: claim.conceptIds,
    prerequisiteConceptIds,
    claimIds: [claim.id],
    evidenceReferenceIds: support.map((ref) => ref.id),
    applicability: ["Only the recorded source wording and scope"],
    limitations: [
      "Not independently verified as an empirical fact",
      "Preserve original source context; no generalization",
    ],
    difficulty: level
      ? level === "unknown"
        ? "intermediate"
        : level
      : run.depth === "deep"
        ? "technical"
        : run.depth === "standard"
          ? "intermediate"
          : "introductory",
    epistemicStatus: "source-reported",
    createdAt: at,
  };
}
