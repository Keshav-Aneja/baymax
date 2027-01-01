import type {
  ClaimAssessment,
  ClaimDraft,
  EvidencePassage,
  EvidenceReference,
  ResearchClaim,
} from "@baymax/contracts/research-curation";
import { evidenceId, normalizeAssertion } from "./passages.policy.ts";

function polarity(value: string) {
  const text = normalizeAssertion(value);
  const negative =
    /\b(?:cannot|can not|does not|do not|is not|are not|will not|never)\b/.test(
      text,
    );
  const root = text
    .replace(/\bcannot\b/g, "can")
    .replace(/\b(can|does|do|is|are|will) not\b/g, "$1")
    .replace(/\bnever\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { root, negative };
}
function relation(
  statement: string,
  passage: EvidencePassage,
  requested: EvidenceReference["relationship"],
): EvidenceReference["relationship"] {
  if (passage.field !== "description") return "contextualizes";
  const claim = normalizeAssertion(statement),
    text = normalizeAssertion(passage.text);
  if (claim === text) return "supports";
  const a = polarity(claim),
    b = polarity(text);
  if (a.root === b.root && a.negative !== b.negative) return "contradicts";
  if (requested === "qualifies" && text.includes(claim)) return "qualifies";
  return "contextualizes";
}
export function assessClaim(
  claim: ResearchClaim,
  draft: ClaimDraft,
  passages: EvidencePassage[],
  at: string,
): { references: EvidenceReference[]; assessment: ClaimAssessment } {
  const proposals = new Map(
    draft.references.map((ref) => [ref.passageId, ref.relationship]),
  );
  // Scan available passages for exact support or explicit opposite polarity, even if omitted by the extractor.
  const refs: EvidenceReference[] = [];
  for (const passage of passages) {
    if (passage.quarantined) continue;
    const requested = proposals.get(passage.id);
    const relationship = relation(
      claim.statement,
      passage,
      requested ?? "contextualizes",
    );
    if (!requested && relationship === "contextualizes") continue;
    refs.push({
      id: evidenceId("reference", [claim.id, passage.id, relationship]),
      claimId: claim.id,
      documentId: passage.documentId,
      documentVersion: passage.documentVersion,
      passageId: passage.id,
      relationship,
      evidenceType: "source-metadata",
      independenceGroupId: passage.independenceGroupId,
      scope: ["source-reported wording", passage.scope],
      limitations: [
        "Metadata or abstract only; source methods and factual truth are not independently verified",
      ],
    });
  }
  // Same assertion text is conservatively one independence group even when republished at distinct URLs.
  const supportGroups = new Set(
    refs
      .filter((ref) => ref.relationship === "supports")
      .map(() => normalizeAssertion(claim.statement)),
  ).size;
  const contradictionGroups = new Set(
    refs
      .filter((ref) => ref.relationship === "contradicts")
      .map((ref) =>
        normalizeAssertion(
          passages.find((p) => p.id === ref.passageId)?.text ?? "",
        ),
      ),
  ).size;
  const status: ClaimAssessment["status"] =
    claim.kind !== "factual"
      ? "non_empirical"
      : supportGroups && contradictionGroups
        ? "disputed"
        : contradictionGroups
          ? "contradicted"
          : supportGroups
            ? "supported"
            : refs.some((ref) => ref.relationship === "qualifies")
              ? "partially_supported"
              : "insufficient_evidence";
  const reasons = [
    "source-attribution-only",
    "semantic entailment beyond exact wording remains unverified",
    ...(contradictionGroups ? ["explicit-polarity-conflict"] : []),
    ...(!supportGroups ? ["no-exact-support"] : []),
  ];
  return {
    references: refs,
    assessment: {
      id: evidenceId("assessment", [claim.id, 1]),
      claimId: claim.id,
      version: 1,
      status,
      supportGroups,
      contradictionGroups,
      referenceIds: refs.map((ref) => ref.id),
      reasons,
      evaluatedAt: at,
    },
  };
}
