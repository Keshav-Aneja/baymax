import type {
  CanonicalSynthesis,
  EvidenceBundle,
  KnowledgeRelationship,
  RankingDecision,
  RankRequest,
  ResearchClaim,
  ResearchRun,
  SynthesisAdvice,
  SynthesisFinding,
} from "@baymax/contracts/research-curation";
import type { Topic } from "@baymax/contracts/user-preference-engine";
import { aggregateRankingScores } from "../ranking/ranking.policy.ts";
import { evidenceId } from "../evidence/passages.policy.ts";
import {
  canonicalClaim,
  groupClaims,
  validateAdvice,
} from "./alignment.policy.ts";

export function synthesize(
  run: ResearchRun,
  bundle: EvidenceBundle,
  topics: readonly Topic[],
  pre: RankingDecision,
  at: string,
  request: RankRequest,
  advice?: SynthesisAdvice,
  modelTried = false,
): CanonicalSynthesis {
  const findings: SynthesisFinding[] = [],
    relationships: KnowledgeRelationship[] = [];
  const assessments = new Map(
    bundle.assessments.map((item) => [item.claimId, item]),
  );
  const claimMap = new Map(bundle.claims.map((claim) => [claim.id, claim]));
  const unresolved = new Set<string>(),
    handledDisputes = new Set<string>();
  function cite(claims: ResearchClaim[]) {
    const ids = new Set(claims.map((claim) => claim.id));
    return bundle.references.filter((ref) => ids.has(ref.claimId));
  }
  function relate(
    claims: ResearchClaim[],
    relationship: KnowledgeRelationship["relationship"],
    confidence: KnowledgeRelationship["confidence"],
  ) {
    const claimIds = claims.map((claim) => claim.id).sort();
    if (claimIds.length < 2) return;
    const id = evidenceId("relation", [run.id, relationship, claimIds]);
    if (relationships.some((item) => item.id === id)) return;
    relationships.push({
      id,
      claimIds,
      conceptIds: [...new Set(claims.flatMap((claim) => claim.conceptIds))],
      relationship,
      confidence,
      evidenceReferenceIds: cite(claims).map((ref) => ref.id),
    });
  }
  function finding(
    claims: ResearchClaim[],
    kind: SynthesisFinding["kind"],
    text: string,
    epistemicStatus: SynthesisFinding["epistemicStatus"],
  ) {
    const id = evidenceId("finding", [
      run.id,
      kind,
      claims.map((c) => c.id).sort(),
    ]);
    if (findings.some((item) => item.id === id)) return;
    findings.push({
      id,
      kind,
      text:
        text.length <= 2400
          ? text
          : (claims[0]?.statement ?? "See linked statements") +
            " (additional statements linked)",
      claimIds: claims.map((claim) => claim.id),
      evidenceReferenceIds: cite(claims).map((ref) => ref.id),
      epistemicStatus,
      limitations: [
        "Preserve original source wording and scope; metadata does not establish empirical truth",
      ],
    });
  }
  for (const group of groupClaims(bundle.claims, topics)) {
    const first = group[0];
    if (!first) continue;
    if (group.length > 1) relate(group, "equivalent_wording", "textual");
    const disputable = group.some((claim) =>
      ["disputed", "contradicted"].includes(
        assessments.get(claim.id)?.status ?? "",
      ),
    );
    if (disputable) {
      if (group.every((item) => handledDisputes.has(item.id))) continue;
      const contradictoryPassages = new Set(
        cite(group)
          .filter((ref) => ref.relationship === "contradicts")
          .map((ref) => ref.passageId),
      );
      const opposingIds = new Set(
        bundle.references
          .filter(
            (ref) =>
              contradictoryPassages.has(ref.passageId) &&
              ref.relationship === "supports",
          )
          .map((ref) => ref.claimId),
      );
      const opposing = [
        ...new Map(
          [...group, ...bundle.claims.filter((c) => opposingIds.has(c.id))].map(
            (c) => [c.id, c],
          ),
        ).values(),
      ];
      for (const claim of opposing) {
        handledDisputes.add(claim.id);
        unresolved.add(claim.id);
      }
      finding(
        opposing,
        "competing_interpretations",
        opposing.map((claim) => claim.statement).join(" | "),
        "disputed",
      );
      relate(opposing, "contradiction", "textual");
      continue;
    }
    const supported = group.filter(
      (c) => assessments.get(c.id)?.status === "supported",
    );
    const others = group.filter(
      (c) => assessments.get(c.id)?.status !== "supported",
    );
    if (supported.length) {
      const refs = cite(supported).filter(
        (ref) => ref.relationship === "supports",
      );
      const independent = new Set(refs.map((ref) => ref.independenceGroupId));
      const agreement = supported.length > 1 && independent.size > 1;
      finding(
        supported,
        agreement ? "consensus" : "context_dependent",
        supported.map((c) => c.statement).join(" | "),
        "source_reported",
      );
    }
    for (const claim of others) {
      unresolved.add(claim.id);
      finding([claim], "context_dependent", claim.statement, "unresolved");
    }
  }
  const supported = bundle.claims.filter(
    (c) =>
      assessments.get(c.id)?.status === "supported" &&
      !handledDisputes.has(c.id),
  );
  let pair: [ResearchClaim, ResearchClaim] | undefined;
  for (const [index, first] of supported.entries()) {
    const second = supported
      .slice(index + 1)
      .find(
        (candidate) =>
          first.conceptIds.some((id) => candidate.conceptIds.includes(id)) &&
          canonicalClaim(first.statement, topics) !==
            canonicalClaim(candidate.statement, topics),
      );
    if (second) {
      pair = [first, second];
      break;
    }
  }
  if (pair) {
    relate(pair, "complementary", "provisional");
    finding(
      pair,
      "derived_insight",
      "Research question: how do the source-reported observations “" +
        pair[0].statement +
        "” and “" +
        pair[1].statement +
        "” relate under comparable assumptions?",
      "inference",
    );
  }
  const valid = advice && validateAdvice(advice, bundle);
  if (valid && advice)
    for (const connection of advice.connections) {
      const claims = connection.claimIds.flatMap(
        (id) => claimMap.get(id) ?? [],
      );
      relate(claims, "proposed_connection", "provisional");
      finding(
        claims,
        "derived_insight",
        "Model-proposed research question: investigate " +
          connection.kind.replaceAll("_", " ") +
          " across the linked claims. No relationship has been verified.",
        "inference",
      );
    }
  // Actual scoped claim attribution replaces the preliminary metadata proxy; uncertainty remains explicit.
  const scores = {
    ...pre.componentScores,
    evidenceQuality: bundle.evidenceCoverage,
    learningValue: Math.min(
      1,
      pre.componentScores.learningValue * 0.5 +
        Math.min(1, bundle.atoms.length / 3) * 0.5,
    ),
  };
  const overallScore = aggregateRankingScores(scores, request);
  const postRanking: RankingDecision = {
    opportunityId: run.opportunity.id,
    profileVersion: run.profileVersion,
    policyVersion: "post-rank-v1",
    stage: "post_research",
    componentScores: scores,
    overallScore,
    decision: bundle.atoms.length > 0 ? "research" : "defer",
    researchDepth: run.depth,
    reasons: [
      "post-research-attribution-coverage",
      "provisional-learning-value",
      ...(unresolved.size ? ["unresolved-claims-preserved"] : []),
    ],
  };
  const sourceDocumentVersions = [
    ...new Map(
      bundle.passages.map((p) => [
        p.documentId + ":" + p.documentVersion,
        { documentId: p.documentId, documentVersion: p.documentVersion },
      ]),
    ).values(),
  ];
  return {
    id: evidenceId("synthesis", [run.id, bundle.version]),
    version: 1,
    runId: run.id,
    userId: run.userId,
    reuseScope:
      bundle.passages.length &&
      bundle.passages.every((p) => p.scope === "public")
        ? "public"
        : "user:" + run.userId,
    sourceDocumentVersions,
    findings,
    relationships,
    unresolvedClaimIds: [...unresolved],
    postRanking,
    generatedBy: valid
      ? "model-assisted"
      : modelTried
        ? "fallback"
        : "deterministic",
    createdAt: at,
  };
}
