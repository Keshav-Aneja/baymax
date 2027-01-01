import assert from "node:assert/strict";
import { type ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  ReviewedTeachingMaterial,
  ResearchBrief,
  RankingDecision,
  RankRequest,
  type ResearchRun,
  type EvidenceBundle,
  type CriterionLink,
} from "@baymax/contracts/research-curation";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { criterionSupport } from "@baymax/research-curation-engine/policies/criterion-support";
import { synthesize } from "@baymax/research-curation-engine/policies/synthesis";
import { reviewedMaterialRevision } from "@baymax/research-curation-engine/policies/reviewed-unit";
import { at, context, doc, plan, run, source } from "./targeted-fixture.ts";

/** Test-only approved material; exactly tied to actual persisted source claims.
 * This does not provide production questions or model-generated approvals. */
export function approveFixture(
  ownerId: string,
  runId: string,
  p: ObjectivePlan,
  bundles: readonly EvidenceBundle[],
) {
  const provisional = p.facets.filter((f) => p.sessionFacetIds.includes(f.id));
  return provisional.flatMap((f) => {
    const results = f.criteria.map((c) =>
      criterionSupport(c, bundles, undefined),
    );
    if (results.some((r) => r.state !== "supported")) return [];
    const links: CriterionLink[] = results.flatMap((r) =>
      r.state === "supported" ? r.links.slice(0, 1) : [],
    );
    const atomIds = [...new Set(links.map((l) => l.atomId))];
    const claimIds = [...new Set(links.map((l) => l.claimId))];
    const claims = bundles
      .flatMap((b) => b.claims)
      .filter((c) => claimIds.includes(c.id));
    const sourceVersions = [
      ...new Map(
        bundles
          .flatMap((b) =>
            b.passages
              .filter((passage) =>
                links.some((l) =>
                  l.referenceIds.some((id) =>
                    b.references.some(
                      (ref) => ref.id === id && ref.passageId === passage.id,
                    ),
                  ),
                ),
              )
              .map((passage) => ({
                documentId: passage.documentId,
                documentVersion: passage.documentVersion,
              })),
          )
          .map((v) => [v.documentId + ":" + v.documentVersion, v]),
      ).values(),
    ];
    const text = claims.map((c) => c.statement).join(" ");
    const materialsIds = new Map(
      provisional.map((facet) => [facet.id, "material-" + facet.id]),
    );
    const id = materialsIds.get(f.id);
    assert.ok(id);
    const conceptId =
      f.targetConceptIds[0] ??
      bundles.flatMap((b) => b.atoms).find((a) => atomIds.includes(a.id))
        ?.conceptIds[0];
    assert.ok(conceptId);
    const material: Omit<ReviewedTeachingMaterial, "contentRevision"> = {
      id,
      ownerId,
      runId,
      planVersion: p.planVersion,
      outcome: f.outcome,
      facetIds: [f.id],
      atomIds,
      links,
      sourceVersions,
      afterMaterialIds: f.afterFacetIds.flatMap((id) => {
        const dep = materialsIds.get(id);
        return dep ? [dep] : [];
      }),
      level: f.role === "definition" ? "introductory" : "intermediate",
      requiredConceptIds: f.confirmedPrerequisiteConceptIds,
      unexplainedTerms: [],
      body: text,
      checkPrompt:
        "Which relationship does the reviewed explanation establish?",
      answerExplanation: text,
      statementBindings: claims.flatMap((c) => [
        { field: "body" as const, text: c.statement, claimIds: [c.id] },
        {
          field: "answerExplanation" as const,
          text: c.statement,
          claimIds: [c.id],
        },
      ]),
      interactionRequired: false,
      check: {
        questionId: "question-" + f.id,
        conceptId,
        criterionIds: f.criteria.map((c) => c.id),
        reviewVersion: "approved-fixture-v1",
        answerClaimIds: claimIds,
      },
    };
    return [
      ReviewedTeachingMaterial.parse({
        ...material,
        contentRevision: reviewedMaterialRevision(material),
      }),
    ];
  });
}
export function lessonFixture(
  id = "lesson-run",
  objective = "Define cache memory and explain how cache memory limits concurrent requests",
  depth: ResearchRun["depth"] = "deep",
) {
  const p = plan(objective, 8);
  const r = {
    ...run(),
    id,
    depth,
    status: "curating" as const,
    opportunity: { ...run().opportunity, learningIntentId: p.intentId },
  };
  const sourceDoc = doc(
    "Cache memory is temporary storage for frequently used data. Cache memory limits concurrent requests because each active request occupies space. Cache memory supports exotic symbolic matrices in specialized calculations.",
    "lesson-" + id,
  );
  const passages = extractPassages([
    { document: sourceDoc, sourceIds: [source.id], score: 0.9 },
  ]);
  const bundle = buildEvidence(
    r,
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
    true,
  );
  const pre = RankingDecision.parse({
    opportunityId: r.opportunity.id,
    profileVersion: r.profileVersion,
    policyVersion: "fixture",
    stage: "pre_research",
    componentScores: {
      relevance: 0.8,
      novelty: 0.8,
      learningValue: 0.8,
      evidenceQuality: 0.8,
      transferability: 0.8,
      practicalValue: 0.8,
      timeliness: 0.8,
    },
    overallScore: 0.8,
    reasons: ["fixture"],
    decision: "research",
    researchDepth: depth,
  });
  const synthesis = synthesize(
    r,
    bundle,
    context.topics,
    pre,
    at,
    RankRequest.parse({}),
  );
  const brief = ResearchBrief.parse({
    userId: r.userId,
    runId: r.id,
    opportunityId: r.opportunity.id,
    profileVersion: 1,
    objective,
    knownConceptIds: [],
    targetConceptIds: ["cache"],
    preferredSourceTypes: [],
    depth,
    budget: r.budget,
    plan: {
      questions: [
        {
          id: "core",
          question: objective,
          query: "Cache memory",
          dependsOn: [],
        },
      ],
      completionCriteria: ["Frozen required criterion"],
    },
    planner: "deterministic",
    createdAt: at,
  });
  const candidate = {
    run: r,
    brief,
    synthesis,
    report: {
      userId: r.userId,
      runId: r.id,
      version: 1,
      gaps: [],
      quality: "qualified" as const,
      unresolvedGapIds: [],
      stopReason: "complete" as const,
      updatedAt: at,
    },
    bundles: [bundle],
    objective: p,
    materials: approveFixture(r.userId, r.id, p, [bundle]),
  };
  const input = {
    context,
    opportunities: [r.opportunity],
    eligibleIds: [r.opportunity.id],
    prerequisites: [],
    evaluations: [],
  };
  return {
    candidate,
    input,
    request: { runIds: [r.id], maxMinutes: 8, mode: "mastery" as const },
  };
}
