import type { Criterion } from "@baymax/contracts/knowledge-opportunities";
import type {
  CriterionLink,
  CriterionResult,
  EvidenceBundle,
  EvidencePassage,
  KnowledgePackage,
  ResearchClaim,
} from "@baymax/contracts/research-curation";
import { normalizeAssertion } from "./passages.policy.ts";
import { sourceCoverageGap } from "./coverage-gap.policy.ts";
import { assessClaim } from "./assessment.policy.ts";
import { explicitOpposition } from "./polarity.policy.ts";

export const criterionRuleVersion = "criterion-rule-v2";
const form = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const nounForms = (term: string) => {
  const words = form(term)
    .replace(/^(?:a|an|the) /, "")
    .split(" ");
  const last = words.at(-1) ?? "";
  if (last.length < 4 || !/^[a-z]+$/.test(last)) return [words.join(" ")];
  const alternate =
    last.endsWith("s") && !/(?:ss|is|us)$/.test(last)
      ? last.slice(0, -1)
      : last.endsWith("s")
        ? last
        : last + "s";
  return [
    ...new Set([words.join(" "), [...words.slice(0, -1), alternate].join(" ")]),
  ];
};
const contains = (text: string, term: string) =>
  nounForms(term).some(
    (value) =>
      Boolean(value) && (" " + form(text) + " ").includes(" " + value + " "),
  );
function directional(
  text: string,
  subject: string,
  object: string,
  predicate: RegExp,
) {
  for (const subjectForm of nounForms(subject)) {
    const before = (" " + text + " ").indexOf(" " + subjectForm + " ");
    if (before < 0) continue;
    const rest = (" " + text + " ").slice(before + subjectForm.length + 1);
    const relationship = predicate.exec(rest);
    if (
      relationship &&
      contains(rest.slice(relationship.index + relationship[0].length), object)
    )
      return true;
  }
  return false;
}
const remark =
  /\b(?:is|are|was|were)\s+(?:compared|studied|analyzed|examined|discussed|investigated|reported|measured)\b/i;

/** Only explicit, scoped relations count. Lexical subject overlap is a candidate, not support. */
export function matchesCriterion(
  criterion: Criterion,
  statement: string,
): boolean {
  const text = form(statement),
    subject = nounForms(criterion.subject).join("|");
  if (
    !subject ||
    !contains(statement, criterion.subject) ||
    criterion.conditions.some((c) => !contains(statement, c))
  )
    return false;
  if (
    sourceCoverageGap(statement) ||
    /\b(?:might|may|could|perhaps|possibly)\b/i.test(statement)
  )
    return false;
  // A restatement of a relationship already present in a "how/why X
  // constrains Y" or "how X uses Y" question is not its mechanism.
  // Require an explicit explanatory clause, without inventing a mechanism
  // or treating a lexical overlap as a reviewed link.
  if (
    /^(?:(?:explain|describe)\s+)?(?:how|why)\b/i.test(criterion.requirement) &&
    ["constrains", "applies"].includes(criterion.relation) &&
    !/\b(?:because|by|through|due to)\s+[^.]{4,}/i.test(statement)
  )
    return false;
  const negative = /\b(?:not|never|no|cannot|can t)\b/.test(text);
  const requestedNegative = criterion.object
    ? /\b(?:not|never|no|cannot)\b/.test(form(criterion.object))
    : false;
  if (negative && !requestedNegative) return false;
  const hasObject =
    criterion.object !== undefined && contains(statement, criterion.object);
  switch (criterion.relation) {
    case "defines": {
      if (remark.test(statement)) return false;
      return new RegExp(
        "^((?:a|an|the) )?" +
          "(?:" +
          subject +
          ")" +
          " (?:is|are|means|refers to) (?:a |an |the )?[\\p{L}\\p{N}].{2,}$",
        "u",
      ).test(text);
    }
    case "part-of":
      return (
        criterion.object !== undefined &&
        directional(
          text,
          criterion.subject,
          criterion.object,
          /\b(?:part of|component of|constituents?|make up|made of|consists of)\b/,
        )
      );
    case "causes":
      return (
        criterion.object !== undefined &&
        directional(
          text,
          criterion.subject,
          criterion.object,
          /\b(?:causes?|triggers?|leads to|results in|prevents?|enables?)\b/,
        )
      );
    case "constrains":
      return (
        criterion.object !== undefined &&
        directional(
          text,
          criterion.subject,
          criterion.object,
          /\b(?:limits?|constrains?|bounds?|restricts?)\b/,
        )
      );
    case "distinguishes":
      return (
        hasObject &&
        criterion.conditions.length > 0 &&
        /\b(?:differs?|whereas|while|compared with|unlike|versus|contrast)\b/.test(
          text,
        )
      );
    case "illustrates":
      return (
        /\b(?:for example|example|instance|suppose|consider)\b/.test(text) &&
        (!criterion.object || hasObject)
      );
    case "observes":
      return (
        /\b(?:observed|measured|recorded|detected|experiment|measurements|observations)\b/.test(
          text,
        ) &&
        (!criterion.object || hasObject)
      );
    case "supports-inference":
      return (
        /\b(?:evidence|observations?|measurements?|experiment)\b/.test(text) &&
        /\b(?:supports?|indicates?|suggests?|consistent with|provided evidence)\b/.test(
          text,
        ) &&
        (!criterion.object || hasObject)
      );
    case "applies":
      return (
        criterion.object !== undefined &&
        directional(
          text,
          criterion.subject,
          criterion.object,
          /\b(?:applies?|uses?|used|use|applicable)\b/,
        )
      );
    case "qualifies":
      return (
        criterion.conditions.length > 0 &&
        /\b(?:only|when|under|depends|limited|condition|except)\b/.test(text) &&
        (!criterion.object || hasObject)
      );
  }
}

function exactClaim(claim: ResearchClaim, passage: EvidencePassage) {
  return (
    passage.field === "description" &&
    !passage.quarantined &&
    normalizeAssertion(claim.statement) === normalizeAssertion(passage.text)
  );
}

export function criterionSupport(
  criterion: Criterion,
  bundles: readonly EvidenceBundle[],
  selected: KnowledgePackage["sequence"] | undefined,
): CriterionResult {
  const passages = bundles.flatMap((b) => b.passages);
  const links: CriterionLink[] = [];
  const uncertain = new Set<string>();
  const conflicted = new Set<string>();
  let unlinkedConflict = false;
  const allClaims = bundles.flatMap((b) => b.claims);
  // Adverse evidence does not disappear when curation excludes an atom.
  for (const claim of allClaims) {
    if (!matchesCriterion(criterion, claim.statement)) continue;
    const assessment = assessClaim(
      claim,
      { statement: claim.statement, kind: claim.kind, references: [] },
      passages,
      claim.createdAt,
    ).assessment;
    if (
      assessment.status === "disputed" ||
      assessment.status === "contradicted"
    ) {
      const opposing = allClaims.filter((other) =>
        explicitOpposition(
          normalizeAssertion(claim.statement),
          normalizeAssertion(other.statement),
        ),
      );
      for (const other of opposing) conflicted.add(other.id);
      if (!opposing.length) unlinkedConflict = true;
    }
  }
  for (const bundle of bundles)
    for (const atom of bundle.atoms) {
      const selectedAtom = selected?.find(
        (item) =>
          item.atom.id === atom.id &&
          JSON.stringify(item.atom) === JSON.stringify(atom),
      );
      if (selected && !selectedAtom) continue;
      for (const claim of bundle.claims.filter((c) =>
        atom.claimIds.includes(c.id),
      )) {
        if (!contains(claim.statement, criterion.subject)) continue;
        if (
          selectedAtom &&
          !selectedAtom.claims.some(
            (c) => JSON.stringify(c) === JSON.stringify(claim),
          )
        )
          continue;
        if (
          claim.kind !== "factual" ||
          claim.scope !== "source-reported" ||
          !matchesCriterion(criterion, claim.statement)
        ) {
          uncertain.add(claim.id);
          continue;
        }
        const result = assessClaim(
          claim,
          { statement: claim.statement, kind: claim.kind, references: [] },
          passages,
          claim.createdAt,
        );
        const assessment = bundle.assessments.find(
          (a) => a.claimId === claim.id,
        );
        if (
          result.assessment.status === "disputed" ||
          result.assessment.status === "contradicted" ||
          assessment?.status === "disputed" ||
          assessment?.status === "contradicted"
        ) {
          const opposing = allClaims.filter((other) =>
            explicitOpposition(
              normalizeAssertion(claim.statement),
              normalizeAssertion(other.statement),
            ),
          );
          for (const other of opposing) conflicted.add(other.id);
          if (!opposing.length) unlinkedConflict = true;
          continue;
        }
        if (
          result.assessment.status !== "supported" ||
          assessment?.status !== "supported"
        ) {
          uncertain.add(claim.id);
          continue;
        }
        const references = bundle.references.filter(
          (r) =>
            r.claimId === claim.id &&
            r.relationship === "supports" &&
            atom.evidenceReferenceIds.includes(r.id) &&
            (!selectedAtom ||
              selectedAtom.evidence.some(
                (e) => JSON.stringify(e) === JSON.stringify(r),
              )) &&
            bundle.passages.some(
              (p) =>
                p.id === r.passageId &&
                p.documentId === r.documentId &&
                p.documentVersion === r.documentVersion &&
                exactClaim(claim, p) &&
                (!selectedAtom ||
                  selectedAtom.passages.some(
                    (selectedPassage) =>
                      JSON.stringify(selectedPassage) === JSON.stringify(p),
                  )),
            ),
        );
        if (!references.length) {
          uncertain.add(claim.id);
          continue;
        }
        links.push({
          criterionId: criterion.id,
          atomId: atom.id,
          claimId: claim.id,
          referenceIds: [...new Set(references.map((r) => r.id))].slice(0, 50),
          basis: "validated-rule",
          basisVersion: criterionRuleVersion,
        });
      }
    }
  if (conflicted.size)
    return {
      state: "conflicted",
      opposingClaimIds: [...conflicted].slice(0, 100),
    };
  if (unlinkedConflict) return { state: "missing", reason: "conflict" };
  if (links.length) return { state: "supported", links: links.slice(0, 50) };
  if (uncertain.size)
    return {
      state: "uncertain",
      candidateClaimIds: [...uncertain].slice(0, 100),
    };
  return { state: "missing", reason: "no-match" };
}
