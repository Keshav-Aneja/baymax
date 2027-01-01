import type {
  KnowledgePackage,
  EvidenceBundle,
} from "@baymax/contracts/research-curation";
import { normalizeAssertion } from "../evidence/passages.policy.ts";
import {
  hasTopicalAnchor,
  type relevanceTarget,
} from "../../shared/relevance.policy.ts";
import { sourceCoverageGap } from "../evidence/coverage-gap.policy.ts";
import { assessClaim } from "../evidence/assessment.policy.ts";

export function critiquePackage(
  value: KnowledgePackage,
  bundles: EvidenceBundle[],
  at: string,
  targets?: ReadonlyMap<string, ReturnType<typeof relevanceTarget>>,
): string[] {
  const reasons = new Set<string>();
  if (value.quality !== "qualified" || !value.sequence.length)
    reasons.add("No eligible qualified knowledge");
  if (
    value.estimatedMinutes !==
      value.sequence.reduce((sum, item) => sum + item.estimatedMinutes, 0) ||
    value.estimatedMinutes > value.maxMinutes
  )
    reasons.add("Learning time exceeds budget");
  if (
    new Set(value.sequence.map((item) => item.atom.id)).size !==
    value.sequence.length
  )
    reasons.add("Duplicate atoms");
  const allPassages = bundles.flatMap((bundle) => bundle.passages);
  for (const item of value.sequence) {
    const matching = bundles.find(
      (bundle) =>
        bundle.runId === item.runId &&
        bundle.atoms.some(
          (atom) =>
            atom.id === item.atom.id &&
            JSON.stringify(atom) === JSON.stringify(item.atom),
        ),
    );
    if (!value.researchRunIds.includes(item.runId) || !matching) {
      reasons.add("Selected atom absent from research artifacts");
      continue;
    }
    if (
      item.atom.epistemicStatus !== "source-reported" ||
      item.claims.length !== item.atom.claimIds.length ||
      item.evidence.length !== item.atom.evidenceReferenceIds.length
    )
      reasons.add("Unsupported epistemic status or missing references");
    for (const claim of item.claims) {
      const target = targets?.get(item.runId);
      if (targets && (!target || !hasTopicalAnchor(claim.statement, target)))
        reasons.add(
          "Selected claim lacks a topical anchor to the learning objective",
        );
      if (
        claim.kind !== "factual" ||
        sourceCoverageGap(claim.statement) ||
        claim.scope !== "source-reported" ||
        !item.atom.claimIds.includes(claim.id) ||
        !matching.claims.some(
          (c) => JSON.stringify(c) === JSON.stringify(claim),
        ) ||
        assessClaim(
          claim,
          { statement: claim.statement, kind: claim.kind, references: [] },
          allPassages,
          at,
        ).assessment.status !== "supported"
      )
        reasons.add("Claim is unsupported or disputed");
      if (
        !item.evidence.some(
          (ref) =>
            ref.claimId === claim.id &&
            ref.relationship === "supports" &&
            item.atom.evidenceReferenceIds.includes(ref.id) &&
            matching.references.some(
              (r) => JSON.stringify(r) === JSON.stringify(ref),
            ) &&
            item.passages.some(
              (p) =>
                p.id === ref.passageId &&
                p.documentId === ref.documentId &&
                p.documentVersion === ref.documentVersion &&
                !p.quarantined &&
                normalizeAssertion(p.text) ===
                  normalizeAssertion(claim.statement) &&
                matching.passages.some(
                  (original) => JSON.stringify(original) === JSON.stringify(p),
                ),
            ),
        )
      )
        reasons.add("Invalid exact passage provenance");
    }
  }
  return [...reasons];
}
