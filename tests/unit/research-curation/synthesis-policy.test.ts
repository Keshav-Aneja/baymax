import assert from "node:assert/strict";
import test from "node:test";
import {
  DocumentInput,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankRequest,
  RankingDecision,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import { synthesize } from "@baymax/research-curation-engine/policies/synthesis";
import {
  canonicalClaim,
  validateAdvice,
} from "@baymax/research-curation-engine/policies/alignment";
const at = "2027-01-01T00:00:00Z";
const opportunity = KnowledgeOpportunity.parse({
  id: "op",
  userId: "u",
  profileVersion: 1,
  title: "MVCC",
  topicIds: ["postgres"],
  candidateDocumentIds: [],
  candidates: [],
  origin: "user_import",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "fixture",
  evidenceIds: [],
  priority: 0.8,
  estimatedMinutes: 10,
});
const run = ResearchRun.parse({
  id: "run",
  userId: "u",
  rankingBatchId: "batch",
  profileVersion: 1,
  opportunity,
  status: "synthesizing",
  depth: "standard",
  budget: { maxDocuments: 6, maxIterations: 3, maxTokens: 0, maxCostMicros: 0 },
  usage: { maxDocuments: 3, maxIterations: 1, maxTokens: 0, maxCostMicros: 0 },
  createdAt: at,
  updatedAt: at,
});
const pre = RankingDecision.parse({
  opportunityId: "op",
  profileVersion: 1,
  policyVersion: "pre-rank-v1",
  stage: "pre_research",
  componentScores: {
    relevance: 0.8,
    novelty: 0.5,
    learningValue: 0.7,
    evidenceQuality: 0.7,
    transferability: 0.5,
    practicalValue: 0.4,
    timeliness: 1,
  },
  overallScore: 0.7,
  reasons: ["fixture"],
  decision: "research",
  researchDepth: "standard",
});
const topics = [
  {
    id: "postgres",
    label: "PostgreSQL",
    kind: "concept" as const,
    aliases: ["Postgres"],
  },
];
function doc(id: string, description: string) {
  const source = defineSource(
    "u",
    { kind: "manual", name: id, access: "private" },
    at,
  );
  return {
    document: normalizeDocument(
      "u",
      source,
      DocumentInput.parse({
        title: id,
        canonicalUrl: "https://example.org/" + id,
        type: "research_paper",
        description,
      }),
      at,
    ),
    sourceIds: [source.id],
    score: 0.8,
  };
}
test("alignment preserves numbers and negation, scopes agreement, and labels synthesis inferences", () => {
  assert.equal(
    canonicalClaim("Postgres uses MVCC.", topics),
    canonicalClaim("PostgreSQL uses MVCC.", topics),
  );
  assert.notEqual(
    canonicalClaim("Postgres uses 2 replicas", topics),
    canonicalClaim("Postgres uses 3 replicas", topics),
  );
  const passages = extractPassages([
    doc("one", "Postgres uses MVCC."),
    doc("two", "PostgreSQL uses MVCC."),
    doc("three", "MVCC can improve concurrency."),
    doc("four", "MVCC cannot improve concurrency."),
    doc("five", "MVCC works through row versions."),
  ]);
  const bundle = buildEvidence(
    run,
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
  );
  const result = synthesize(
    run,
    bundle,
    topics,
    pre,
    at,
    RankRequest.parse({}),
  );
  assert.ok(
    result.findings.some(
      (f) => f.kind === "consensus" && f.epistemicStatus === "source_reported",
    ),
  );
  assert.ok(
    result.findings.some(
      (f) =>
        f.kind === "competing_interpretations" &&
        f.epistemicStatus === "disputed",
    ),
  );
  assert.ok(
    result.findings.some(
      (f) => f.kind === "derived_insight" && f.epistemicStatus === "inference",
    ),
  );
  assert.ok(
    result.relationships.some((r) => r.relationship === "equivalent_wording"),
  );
  assert.ok(
    result.findings.every((f) =>
      f.evidenceReferenceIds.every((id) =>
        bundle.references.some((r) => r.id === id),
      ),
    ),
  );
  assert.equal(result.postRanking.stage, "post_research");
  assert.equal(
    result.postRanking.componentScores.evidenceQuality,
    bundle.evidenceCoverage,
  );
  assert.equal(result.reuseScope, "user:u");
  const fake = {
    connections: [
      {
        claimIds: [bundle.claims[0]!.id, "invented"],
        kind: "possible_equivalence" as const,
      },
    ],
  };
  assert.equal(validateAdvice(fake, bundle), false);
  const fallback = synthesize(
    run,
    bundle,
    topics,
    pre,
    at,
    RankRequest.parse({}),
    fake,
    true,
  );
  assert.equal(fallback.generatedBy, "fallback");
  assert.ok(
    !fallback.relationships.some((r) => r.claimIds.includes("invented")),
  );
});
test("reprinted source wording alone cannot create consensus", () => {
  const passages = extractPassages([
    doc("one", "MVCC uses row versions."),
    doc("two", "MVCC uses row versions."),
  ]);
  const bundle = buildEvidence(
    run,
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
  );
  const result = synthesize(
    run,
    bundle,
    topics,
    pre,
    at,
    RankRequest.parse({}),
  );
  assert.ok(!result.findings.some((f) => f.kind === "consensus"));
});
