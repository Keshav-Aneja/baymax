import type {
  EvidenceBundle,
  EvidencePassage,
  ExtractionOutput,
  ResearchRun,
  ResearchClaim,
  ClaimAssessment,
  EvidenceReference,
  KnowledgeAtom,
} from "@baymax/contracts/research-curation";
import { evidenceId, normalizeAssertion } from "./passages.policy.ts";
import { assessClaim } from "./assessment.policy.ts";
import { atomFor } from "./atoms.policy.ts";
import { validateDrafts } from "./extraction.policy.ts";
export function buildEvidence(
  run: ResearchRun,
  passages: EvidencePassage[],
  extraction: ExtractionOutput,
  method: EvidenceBundle["extraction"],
  prerequisites: string[],
  at: string,
  contentDifficulty = false,
): EvidenceBundle {
  if (!validateDrafts(extraction, passages))
    throw new Error("Extraction references are not valid authorized passages");
  const claims: ResearchClaim[] = [],
    references: EvidenceReference[] = [],
    assessments: ClaimAssessment[] = [],
    atoms: KnowledgeAtom[] = [];
  const seen = new Set<string>();
  for (const draft of extraction.claims) {
    const normalized = normalizeAssertion(draft.statement);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    const claim: ResearchClaim = {
      id: evidenceId("claim", [run.userId, run.id, normalized]),
      version: 1,
      statement: draft.statement,
      kind: draft.kind,
      scope: passages.some(
        (p) =>
          !p.quarantined &&
          p.field === "description" &&
          normalizeAssertion(p.text) === normalized,
      )
        ? "source-reported"
        : "proposed",
      conceptIds: run.opportunity.topicIds,
      createdAt: at,
    };
    const assessed = assessClaim(claim, draft, passages, at);
    claims.push(claim);
    references.push(...assessed.references);
    assessments.push(assessed.assessment);
    const atom = atomFor(
      run,
      claim,
      assessed.assessment,
      assessed.references,
      prerequisites,
      at,
      contentDifficulty,
    );
    if (atom) atoms.push(atom);
  }
  const factual = claims.filter((claim) => claim.kind === "factual");
  const supported = factual.filter((claim) =>
    assessments.some(
      (item) => item.claimId === claim.id && item.status === "supported",
    ),
  ).length;
  return {
    userId: run.userId,
    runId: run.id,
    version: 1,
    createdAt: at,
    extraction: method,
    passages,
    claims,
    references,
    assessments,
    atoms,
    evidenceCoverage: factual.length ? supported / factual.length : 0,
    limitations: [
      "Coverage measures exact source attribution, not independently established truth",
      "Only authorized metadata or source-provided descriptions were available",
    ],
  };
}
