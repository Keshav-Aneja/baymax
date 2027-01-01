import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  ReviewedTeachingMaterial,
  Unit,
  type CuratedAtom,
  type EvidenceBundle,
  type GapReason,
  type Fit,
  type CriterionLink,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { evidenceId, normalizeAssertion } from "../evidence/passages.policy.ts";
import {
  criterionSupport,
  matchesCriterion,
} from "../evidence/criterion-support.policy.ts";
import { conceptPermitted, teachingFit } from "./teaching-fit.policy.ts";
export type ReviewedUnit = {
  unit: Unit;
  material: ReviewedTeachingMaterial;
  items: CuratedAtom[];
  key: string;
  fitScore: number;
};
export type UnitResult =
  | { kind: "eligible"; candidate: ReviewedUnit }
  | {
      kind: "rejected";
      facetIds: string[];
      reason: GapReason;
      reviewedLinks?: CriterionLink[];
    };
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Revision pins reviewed text, its exact claim lineage and check identity.
 * Editors cannot change the body under an old public unit reference. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => compare(a, b))
        .map(([key, v]) => [key, canonical(v)]),
    );
  return value;
}
export function reviewedMaterialRevision(
  material: Omit<ReviewedTeachingMaterial, "contentRevision">,
) {
  return evidenceId(
    "lesson-content",
    canonical([
      material.ownerId,
      material.runId,
      material.planVersion,
      material.id,
      material.outcome,
      material.facetIds,
      material.atomIds,
      material.links,
      material.sourceVersions,
      material.afterMaterialIds,
      material.level,
      material.requiredConceptIds,
      material.unexplainedTerms,
      material.body,
      material.workedExample ?? null,
      material.statementBindings,
      material.checkPrompt,
      material.answerExplanation,
      material.interactionRequired,
      material.check,
    ]),
  );
}
export const unitIdentity = (material: ReviewedTeachingMaterial) =>
  evidenceId("unit", [
    material.ownerId,
    material.runId,
    material.id,
    material.contentRevision,
  ]);
const unique = (values: readonly string[]) => [...new Set(values)].sort();

function exactLink(link: CriterionLink, item: CuratedAtom) {
  const claim = item.claims.find((c) => c.id === link.claimId);
  return Boolean(
    claim &&
    link.atomId === item.atom.id &&
    claim.kind === "factual" &&
    claim.scope === "source-reported" &&
    link.referenceIds.every((id) =>
      item.evidence.some(
        (ref) =>
          ref.id === id &&
          ref.claimId === claim.id &&
          ref.relationship === "supports" &&
          item.passages.some(
            (p) =>
              p.id === ref.passageId &&
              p.field === "description" &&
              !p.quarantined &&
              p.documentId === ref.documentId &&
              p.documentVersion === ref.documentVersion &&
              normalizeAssertion(p.text) ===
                normalizeAssertion(claim.statement),
          ),
      ),
    ),
  );
}
/** Authoritative, reviewed material must be exact and current, and cannot
 * bypass the existing research hard gates or the original frozen scope. */
export function reviewedUnit(
  raw: ReviewedTeachingMaterial,
  plan: ObjectivePlan,
  eligible: readonly CuratedAtom[],
  bundles: readonly EvidenceBundle[],
  context: LearnerContext,
  at: string,
  materials: readonly ReviewedTeachingMaterial[],
): UnitResult {
  const material = ReviewedTeachingMaterial.parse(raw);
  const reject = (reason: GapReason): UnitResult => ({
    kind: "rejected",
    facetIds: material.facetIds,
    reason,
  });
  if (
    material.ownerId !== context.profile.userId ||
    material.planVersion !== plan.planVersion ||
    plan.profileVersion !== context.profile.version ||
    plan.planningState !== "assessable"
  )
    return reject("unassessed");
  if (reviewedMaterialRevision(material) !== material.contentRevision)
    return reject("no-check");
  const facets = plan.facets.filter(
    (f) =>
      material.facetIds.includes(f.id) && plan.sessionFacetIds.includes(f.id),
  );
  if (facets.length !== material.facetIds.length) return reject("unparsed");
  const criteria = facets.flatMap((f) => f.criteria);
  const items = material.atomIds.flatMap((id) => {
    const item = eligible.find(
      (i) => i.runId === material.runId && i.atom.id === id,
    );
    return item ? [item] : [];
  });
  if (items.length !== material.atomIds.length)
    return reject("inadequate-support");
  const sources = unique(
    items.flatMap((i) =>
      i.passages.map((p) => p.documentId + ":" + p.documentVersion),
    ),
  );
  if (
    JSON.stringify(sources) !==
    JSON.stringify(
      unique(
        material.sourceVersions.map(
          (v) => v.documentId + ":" + v.documentVersion,
        ),
      ),
    )
  )
    return reject("no-access");
  if (
    !conceptPermitted(context, material.check.conceptId) ||
    !items.some((i) => i.atom.conceptIds.includes(material.check.conceptId)) ||
    JSON.stringify(unique(material.check.criterionIds)) !==
      JSON.stringify(unique(criteria.map((c) => c.id))) ||
    material.check.answerClaimIds.some(
      (id) => !items.some((i) => i.claims.some((c) => c.id === id)),
    )
  )
    return reject("no-check");
  const claims = new Set(items.flatMap((i) => i.claims.map((c) => c.id)));
  const sentenceKeys = new Set<string>();
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  for (const field of ["body", "workedExample", "answerExplanation"] as const) {
    const value = material[field];
    if (!value) continue;
    for (const segment of segmenter.segment(value)) {
      const text = segment.segment.trim();
      if (text) sentenceKeys.add(field + "\0" + text);
    }
  }
  const bindings = new Set(
    material.statementBindings.map((b) => b.field + "\0" + b.text),
  );
  if (
    bindings.size !== material.statementBindings.length ||
    bindings.size !== sentenceKeys.size ||
    [...sentenceKeys].some((key) => !bindings.has(key)) ||
    material.statementBindings.some((b) =>
      b.claimIds.some((id) => !claims.has(id)),
    ) ||
    material.check.answerClaimIds.some(
      (id) =>
        !material.statementBindings.some(
          (b) => b.field === "answerExplanation" && b.claimIds.includes(id),
        ),
    ) ||
    material.statementBindings.some(
      (b) =>
        b.field === "answerExplanation" &&
        b.claimIds.some((id) => !material.check.answerClaimIds.includes(id)),
    )
  )
    return reject("no-check");
  if (
    material.links.some((l) => !criteria.some((c) => c.id === l.criterionId)) ||
    items.some((i) => !material.links.some((l) => l.atomId === i.atom.id))
  )
    return reject("inadequate-support");
  for (const criterion of criteria) {
    const current = criterionSupport(criterion, bundles, items);
    if (
      current.state === "conflicted" ||
      (current.state === "missing" && current.reason === "conflict")
    )
      return reject("conflict");
    const links = material.links.filter((l) => l.criterionId === criterion.id);
    if (!links.length) return reject("inadequate-support");
    for (const link of links) {
      const item = items.find((i) => i.atom.id === link.atomId);
      if (!item || !exactLink(link, item)) return reject("inadequate-support");
      if (
        link.basis === "validated-rule" &&
        (current.state !== "supported" ||
          !current.links.some(
            (l) =>
              l.atomId === link.atomId &&
              l.claimId === link.claimId &&
              l.basisVersion === link.basisVersion &&
              link.referenceIds.every((id) => l.referenceIds.includes(id)),
          ))
      )
        return reject("inadequate-support");
      if (
        link.basis === "reviewed" &&
        criterion.relation === "defines" &&
        !item.claims.some(
          (c) =>
            c.id === link.claimId && matchesCriterion(criterion, c.statement),
        )
      )
        return reject("inadequate-support");
      if (
        link.basis === "reviewed" &&
        link.basisVersion !== material.check.reviewVersion
      )
        return reject("no-check");
    }
  }
  if (
    material.check.answerClaimIds.some(
      (id) => !material.links.some((l) => l.claimId === id),
    )
  )
    return reject("no-check");
  const rejectFit = (reason: GapReason): UnitResult => ({
    kind: "rejected",
    facetIds: material.facetIds,
    reason,
    reviewedLinks: material.links,
  });
  const confirmed = unique(
    facets.flatMap((f) => f.confirmedPrerequisiteConceptIds),
  );
  const fits: Fit[] = [];
  for (const item of items) {
    const fit = teachingFit(item, context, at, material, confirmed);
    if (fit.failure) return rejectFit(fit.failure);
    fits.push(fit.fit);
  }
  const dependencyIds = material.afterMaterialIds.map((id) =>
    materials.find(
      (m) =>
        m.id === id &&
        m.runId === material.runId &&
        m.ownerId === material.ownerId &&
        m.planVersion === material.planVersion,
    ),
  );
  if (dependencyIds.some((d) => d === undefined))
    return rejectFit("prerequisite");
  const seen = new Set<string>();
  const inheritedFacets = new Set(material.facetIds);
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const dependency = materials.find(
      (m) =>
        m.id === id &&
        m.runId === material.runId &&
        m.ownerId === material.ownerId &&
        m.planVersion === material.planVersion,
    );
    if (dependency) {
      for (const f of dependency.facetIds) inheritedFacets.add(f);
      for (const next of dependency.afterMaterialIds) visit(next);
    }
  };
  for (const id of material.afterMaterialIds) visit(id);
  if (
    facets.some((f) => f.afterFacetIds.some((id) => !inheritedFacets.has(id)))
  )
    return rejectFit("prerequisite");
  const declared = dependencyIds.flatMap((d) => (d ? [unitIdentity(d)] : []));
  const count = wordCount(
    [
      material.body,
      material.workedExample ?? "",
      material.checkPrompt,
      material.answerExplanation,
    ].join(" "),
  );
  const minutes = Math.max(
    2,
    items.length,
    Math.ceil(count / 160) + 1 + Number(material.interactionRequired),
  );
  if (minutes > 180) return rejectFit("time");
  const unit = Unit.parse({
    id: unitIdentity(material),
    runId: material.runId,
    outcome: material.outcome,
    facetIds: material.facetIds,
    atomIds: material.atomIds,
    links: material.links,
    fits,
    afterUnitIds: declared,
    check: material.check,
    minutes,
    contentRevision: material.contentRevision,
  });
  const key = JSON.stringify([
    normalizeAssertion(material.outcome),
    ...items.map((i) => normalizeAssertion(i.atom.canonicalExplanation)).sort(),
    normalizeAssertion(material.body),
    normalizeAssertion(material.checkPrompt),
    ...items
      .flatMap((i) =>
        i.passages.map((p) =>
          JSON.stringify([p.canonicalUrl, p.documentVersion, p.start, p.end]),
        ),
      )
      .sort(),
  ]);
  return {
    kind: "eligible",
    candidate: {
      unit,
      material,
      items,
      key,
      fitScore: material.level === "introductory" ? 2 : 1,
    },
  };
}
/** Atom minutes are a whole-unit estimate, apportioned with a minimum of one. */
export function allocateUnitMinutes(candidate: ReviewedUnit): CuratedAtom[] {
  const items = candidate.items;
  const weights = items.map((i) =>
    Math.max(1, wordCount(i.atom.canonicalExplanation)),
  );
  const extra = candidate.unit.minutes - items.length;
  const sum = weights.reduce((a, b) => a + b, 0);
  const shares = weights.map((w) => (extra * w) / sum);
  const allocation = shares.map((n) => 1 + Math.floor(n));
  let remaining =
    candidate.unit.minutes - allocation.reduce((a, b) => a + b, 0);
  const order = items
    .map((i, index) => ({
      index,
      fraction: (shares[index] ?? 0) - Math.floor(shares[index] ?? 0),
      key: normalizeAssertion(i.atom.canonicalExplanation),
    }))
    .sort((a, b) => b.fraction - a.fraction || compare(a.key, b.key));
  for (const { index } of order)
    if (remaining > 0) {
      allocation[index] = (allocation[index] ?? 1) + 1;
      remaining--;
    }
  return items.map((item, index) => ({
    ...item,
    estimatedMinutes: allocation[index] ?? 1,
    personalizationReasons: [
      "Reviewed teaching material and exact criterion evidence",
    ],
  }));
}
