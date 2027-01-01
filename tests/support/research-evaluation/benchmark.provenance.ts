import type {
  EvidencePassage,
  EvidenceReference,
  ResearchClaim,
} from "@baymax/contracts/research-curation";
import { same } from "./benchmark.metrics.ts";
import type { EvaluationView } from "./benchmark.view.ts";

/** Independently validate stored source identity, offsets, exact support and lineage. */
export function verifyProvenance({
  byUrl,
  documents,
  bundles,
  retrieved,
  candidateUrls,
  selected,
}: EvaluationView) {
  const violations: string[] = [];
  const permittedUrl = (url: string) => byUrl.get(url)?.owner === "learner";
  const bad = (message: string) => violations.push(message);
  for (const url of [...candidateUrls, ...retrieved])
    if (!permittedUrl(url)) bad("Unauthorized or unknown document: " + url);
  const validPassage = (passage: EvidencePassage) => {
    const doc = documents.get(passage.documentId);
    const fixture = byUrl.get(passage.canonicalUrl);
    const original = passage.field === "title" ? fixture?.title : fixture?.text;
    return Boolean(
      doc &&
      fixture?.owner === "learner" &&
      doc.content.canonicalUrl === passage.canonicalUrl &&
      doc.version === passage.documentVersion &&
      doc.scope === passage.scope &&
      passage.scope === "user:benchmark-learner" &&
      passage.sourceIds.includes(doc.sourceId) &&
      passage.sourceIds.every((id) => id === doc.sourceId) &&
      original?.slice(passage.start, passage.end) === passage.text &&
      passage.end > passage.start,
    );
  };
  const validReference = (
    ref: EvidenceReference,
    claim: ResearchClaim | undefined,
    passage: EvidencePassage | undefined,
  ) =>
    Boolean(
      claim &&
      passage &&
      validPassage(passage) &&
      !passage.quarantined &&
      passage.id === ref.passageId &&
      passage.documentId === ref.documentId &&
      passage.documentVersion === ref.documentVersion &&
      passage.independenceGroupId === ref.independenceGroupId &&
      claim.id === ref.claimId &&
      (ref.relationship !== "supports" ||
        (passage.field === "description" &&
          same(claim.statement, passage.text))),
    );
  let validRefs = 0,
    totalRefs = 0;
  for (const bundle of bundles) {
    for (const passage of bundle.passages)
      if (!validPassage(passage))
        bad("Invalid passage: " + passage.canonicalUrl);
    for (const ref of bundle.references) {
      totalRefs++;
      if (
        validReference(
          ref,
          bundle.claims.find((claim) => claim.id === ref.claimId),
          bundle.passages.find((p) => p.id === ref.passageId),
        )
      )
        validRefs++;
      else bad("Invalid evidence reference");
    }
    for (const claim of bundle.claims) {
      const assessment = bundle.assessments.find(
        (item) => item.claimId === claim.id,
      );
      if (assessment?.status !== "supported") continue;
      const independent = new Set(
        bundle.references
          .filter(
            (ref) =>
              ref.claimId === claim.id && ref.relationship === "supports",
          )
          .map((ref) => {
            const passage = bundle.passages.find((p) => p.id === ref.passageId);
            return passage
              ? byUrl.get(passage.canonicalUrl)?.lineage
              : undefined;
          })
          .filter(Boolean),
      );
      if (assessment.supportGroups > independent.size)
        bad("Inflated independence: " + claim.statement);
    }
  }
  for (const item of selected) {
    const referenced = new Set(
      item.claims
        .filter((claim) =>
          item.evidence.some(
            (ref) =>
              ref.relationship === "supports" &&
              validReference(
                ref,
                claim,
                item.passages.find((p) => p.id === ref.passageId),
              ),
          ),
        )
        .map((claim) => claim.id),
    );
    for (const claim of item.claims)
      if (!referenced.has(claim.id))
        bad("Delivered claim lacks valid support: " + claim.statement);
    for (const ref of item.evidence)
      if (
        !validReference(
          ref,
          item.claims.find((c) => c.id === ref.claimId),
          item.passages.find((p) => p.id === ref.passageId),
        )
      )
        bad("Invalid delivered reference");
  }
  return { violations, validRefs, totalRefs };
}
