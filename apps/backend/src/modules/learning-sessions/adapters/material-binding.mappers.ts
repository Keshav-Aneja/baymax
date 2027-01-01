import { unexplainedNotation } from "@baymax/research-curation-engine/policies/teaching-level";
import { createHash } from "node:crypto";
import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  ReviewedTeachingMaterial,
  type CriterionLink,
  type EvidenceBundle,
} from "@baymax/contracts/research-curation";
import type { ReviewedMaterialView } from "@baymax/learning-session-engine/authority";
import type {
  SupportRef,
  SessionView,
} from "@baymax/contracts/learning-sessions";
import { criterionSupport } from "@baymax/research-curation-engine/policies/criterion-support";
import { reviewedMaterialRevision } from "@baymax/research-curation-engine/policies/reviewed-unit";
const key = (prefix: string, parts: unknown) =>
  prefix +
  "-" +
  createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
const unique = (a: readonly string[]) => [...new Set(a)].sort();
const refKey = (r: SupportRef) =>
  JSON.stringify([
    r.documentId,
    r.documentVersion,
    r.field,
    r.start,
    r.end,
    r.exactText,
    r.criterionId,
  ]);
const materialId = (v: ReviewedMaterialView) =>
  key("material", [v.stored.material.id, v.stored.material.revision]);
export type BoundMaterial = {
  view: ReviewedMaterialView;
  material: ReviewedTeachingMaterial;
  blocks: SessionView["blocks"];
};
function sentences(text: string) {
  return [
    ...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text),
  ]
    .map((s) => s.segment.trim())
    .filter(Boolean);
}

export function bindReviewedMaterials(
  ownerId: string,
  runId: string,
  plan: ObjectivePlan,
  bundles: readonly EvidenceBundle[],
  views: readonly ReviewedMaterialView[],
): BoundMaterial[] {
  return views.flatMap((view) => {
    const m = view.stored.material;
    if (view.stored.ownerId !== ownerId || m.planVersion !== plan.planVersion)
      return [];
    const reviewVersion = key("review", [
      m.review.version,
      m.revision,
      view.stored.questionRevision,
    ]);
    const refs = [...m.blocks.flatMap((b) => b.support), ...m.answerSupport];
    const bound = new Map<string, CriterionLink>();
    for (const ref of refs) {
      const check = view.inspection.supports.find(
        (s) => refKey(s.ref) === refKey(ref),
      );
      const criterion = plan.facets
        .flatMap((f) => f.criteria)
        .find((c) => c.id === ref.criterionId);
      if (!check || !criterion) return [];
      const evidence = bundles.flatMap((bundle) =>
        bundle.passages
          .filter(
            (p) =>
              p.documentId === ref.documentId &&
              p.documentVersion === ref.documentVersion &&
              p.field === ref.field &&
              p.start === ref.start &&
              p.end === ref.end &&
              p.text === ref.exactText &&
              !p.quarantined,
          )
          .flatMap((p) =>
            bundle.references
              .filter(
                (r) => r.passageId === p.id && r.relationship === "supports",
              )
              .flatMap((r) =>
                bundle.atoms
                  .filter(
                    (a) =>
                      a.claimIds.includes(r.claimId) &&
                      a.evidenceReferenceIds.includes(r.id),
                  )
                  .map((a) => ({ r, a, bundle })),
              ),
          ),
      );
      const exact = evidence.find(
        (x) =>
          x.bundle.claims.some(
            (c) =>
              c.id === x.r.claimId &&
              c.statement === ref.exactText &&
              c.kind === "factual" &&
              c.scope === "source-reported",
          ) &&
          x.bundle.assessments.some(
            (a) => a.claimId === x.r.claimId && a.status === "supported",
          ),
      );
      if (!exact) return [];
      const result = criterionSupport(criterion, bundles, undefined);
      if (
        result.state === "conflicted" ||
        (result.state === "missing" && result.reason === "conflict")
      )
        return [];
      const rule =
        result.state === "supported"
          ? result.links.find(
              (l) =>
                l.atomId === exact.a.id &&
                l.claimId === exact.r.claimId &&
                l.referenceIds.includes(exact.r.id),
            )
          : undefined;
      if (
        !rule &&
        (!check.reviewedEligible ||
          !m.review.mappings.some((x) => x.criterionId === criterion.id))
      )
        return [];
      bound.set(
        refKey(ref),
        rule ?? {
          criterionId: criterion.id,
          claimId: exact.r.claimId,
          atomId: exact.a.id,
          referenceIds: [exact.r.id],
          basis: "reviewed",
          basisVersion: reviewVersion,
        },
      );
    }
    const links = [
      ...new Map(
        [...bound.values()].map((l) => [JSON.stringify(l), l]),
      ).values(),
    ];
    const atomIds = unique(links.map((l) => l.atomId));
    const facets = plan.facets.filter((f) =>
      f.criteria.some((c) => m.criterionIds.includes(c.id)),
    );
    if (
      facets.some(
        (f) =>
          !plan.sessionFacetIds.includes(f.id) ||
          f.criteria.some((c) => !m.criterionIds.includes(c.id)),
      )
    )
      return [];
    const needed = unique(
      facets
        .flatMap((f) => f.afterFacetIds)
        .filter((id) => !facets.some((f) => f.id === id)),
    );
    const afterMaterialIds: string[] = [];
    for (const id of needed) {
      const dependency = views.find(
        (v) =>
          v !== view &&
          plan.facets
            .find((f) => f.id === id)
            ?.criteria.every((c) =>
              v.stored.material.criterionIds.includes(c.id),
            ),
      );
      if (!dependency) return [];
      afterMaterialIds.push(materialId(dependency));
    }
    const supportedSources = new Set(
      refs.map((r) => r.documentId + ":" + r.documentVersion),
    );
    const versions = [
      ...new Map(
        bundles
          .flatMap((b) =>
            b.atoms
              .filter((a) => atomIds.includes(a.id))
              .flatMap((a) =>
                b.references
                  .filter((r) => a.evidenceReferenceIds.includes(r.id))
                  .map((r) => ({
                    documentId: r.documentId,
                    documentVersion: r.documentVersion,
                  })),
              ),
          )
          .map((v) => [v.documentId + ":" + v.documentVersion, v]),
      ).values(),
    ];
    if (
      versions.some(
        (v) => !supportedSources.has(v.documentId + ":" + v.documentVersion),
      )
    )
      return [];
    const claimIds = (supports: readonly SupportRef[]) =>
      unique(
        supports.flatMap((ref) => {
          const link = bound.get(refKey(ref));
          return link ? [link.claimId] : [];
        }),
      );
    const bodyBlocks = m.blocks.filter((b) => b.kind !== "example");
    const exampleBlocks = m.blocks.filter((b) => b.kind === "example");
    const body = bodyBlocks.map((b) => b.text).join("\n\n");
    if (!body) return [];
    const workedExample = exampleBlocks.map((b) => b.text).join("\n\n");
    const q = view.inspection.question;
    const binding = (
      blocks: typeof m.blocks,
      field: "body" | "workedExample",
    ) =>
      blocks.flatMap((b) =>
        sentences(b.text).map((text) => ({
          field,
          text,
          claimIds: claimIds(b.support),
        })),
      );
    const statementBindings = [
      ...binding(bodyBlocks, "body"),
      ...binding(exampleBlocks, "workedExample"),
      ...sentences(q.explanation).map((text) => ({
        field: "answerExplanation" as const,
        text,
        claimIds: claimIds(m.answerSupport),
      })),
    ];
    // Separate reviewed paragraphs may repeat a sentence. Merge the exact
    // bindings rather than producing duplicate IDs or dropping its evidence.
    const merged = new Map<string, (typeof statementBindings)[number]>();
    for (const b of statementBindings) {
      const id = b.field + "\0" + b.text,
        prior = merged.get(id);
      merged.set(id, {
        ...b,
        claimIds: unique([...(prior?.claimIds ?? []), ...b.claimIds]),
      });
    }
    const material: Omit<ReviewedTeachingMaterial, "contentRevision"> = {
      id: materialId(view),
      ownerId,
      runId,
      planVersion: plan.planVersion,
      outcome: m.outcome,
      facetIds: facets.map((f) => f.id),
      atomIds,
      links,
      sourceVersions: versions,
      afterMaterialIds: unique(afterMaterialIds),
      level: m.level,
      requiredConceptIds: m.requiredConceptIds,
      unexplainedTerms: unexplainedNotation(body + " " + workedExample),
      body,
      ...(workedExample ? { workedExample } : {}),
      statementBindings: [...merged.values()],
      checkPrompt: q.prompt,
      answerExplanation: q.explanation,
      interactionRequired: false,
      check: {
        questionId: q.id,
        conceptId: m.conceptId,
        criterionIds: m.criterionIds,
        reviewVersion,
        answerClaimIds: claimIds(m.answerSupport),
      },
    };
    const parsed = ReviewedTeachingMaterial.safeParse({
      ...material,
      contentRevision: reviewedMaterialRevision(material),
    });
    if (!parsed.success) return [];
    const blocks = m.blocks.map((b) => ({
      kind: b.kind,
      text: b.text,
      citations: b.support.flatMap((ref) => {
        const verified = view.inspection.supports.find(
          (s) => refKey(s.ref) === refKey(ref),
        );
        return verified
          ? [
              {
                documentId: ref.documentId,
                version: ref.documentVersion,
                source: verified.document.content.canonicalUrl,
                exactText: ref.exactText,
              },
            ]
          : [];
      }),
    }));
    if (blocks.some((b) => b.citations.length === 0)) return [];
    return [{ view, material: parsed.data, blocks }];
  });
}
