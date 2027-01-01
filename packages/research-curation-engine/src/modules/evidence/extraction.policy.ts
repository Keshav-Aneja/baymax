import type {
  ClaimDraft,
  EvidencePassage,
  ExtractionOutput,
} from "@baymax/contracts/research-curation";
import { normalizeAssertion, suspicious } from "./passages.policy.ts";

function kind(text: string): ClaimDraft["kind"] {
  if (/\b(?:i think|in my opinion|we believe|i believe|should)\b/i.test(text))
    return "opinion";
  if (
    /\b(?:may|might|perhaps|could|hypothesis|suggests?)\b/i.test(text) ||
    text.endsWith("?")
  )
    return "hypothesis";
  return "factual";
}
export function extractClaims(passages: EvidencePassage[]): ExtractionOutput {
  const byStatement = new Map<string, ClaimDraft>();
  for (const passage of passages) {
    if (
      passage.field !== "description" ||
      passage.quarantined ||
      passage.text.length < 10
    )
      continue;
    const normalized = normalizeAssertion(passage.text);
    const previous = byStatement.get(normalized);
    if (previous) {
      if (previous.references.length < 50)
        previous.references.push({
          passageId: passage.id,
          relationship: "supports",
        });
    } else if (byStatement.size < 100) {
      byStatement.set(normalized, {
        statement: passage.text,
        kind: kind(passage.text),
        references: [{ passageId: passage.id, relationship: "supports" }],
      });
    }
  }
  return { claims: [...byStatement.values()] };
}
export function validateDrafts(
  drafts: ExtractionOutput,
  passages: EvidencePassage[],
) {
  const visible = new Map(
    passages.filter((p) => !p.quarantined).map((p) => [p.id, p]),
  );
  return drafts.claims.every(
    (claim) =>
      !suspicious(claim.statement) &&
      claim.references.every((ref) => visible.has(ref.passageId)),
  );
}
