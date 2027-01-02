import test from "node:test";
import assert from "node:assert/strict";
import type {
  EvidenceBundle,
  EvidencePassage,
  ResearchClaim,
} from "@baymax/contracts/research-curation";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import {
  acceptedDecision,
  lineageGroups,
  methodIndicators,
  literalRelation,
  selectPairs,
} from "@baymax/research-curation-engine/policies/verification";
const at = "2027-01-02T00:00:00Z";
function pair(statement: string, text: string, id = "p") {
  const claim: ResearchClaim = {
    id: "claim-" + id,
    version: 1,
    statement,
    kind: "factual",
    scope: "proposed",
    conceptIds: [],
    createdAt: at,
  };
  const passage: EvidencePassage = {
    id: "passage-" + id,
    documentId: "doc-" + id,
    documentVersion: 1,
    scope: "public",
    sourceIds: ["source"],
    field: "description",
    start: 0,
    end: text.length,
    text,
    canonicalUrl: "https://example.org/" + id,
    documentType: "research_paper",
    independenceGroupId: "group-" + id,
    quarantined: false,
  };
  return { id, claim, passage };
}
function doc(p: ReturnType<typeof pair>, url: string, doi?: string): Document {
  return {
    id: p.passage.documentId,
    version: 1,
    scope: "public",
    sourceId: "source",
    contentHash: "a".repeat(64),
    discoveredAt: at,
    content: {
      title: "Study",
      canonicalUrl: url,
      type: "research_paper",
      access: "public",
      description: p.passage.text,
      authors: [],
      references: [],
      ...(doi ? { doi } : {}),
    },
  };
}
test("semantic relationship cannot override polarity, quantities or hallucinated quotes", () => {
  const exact = pair(
    "The system does not improve throughput.",
    "The system improves throughput.",
  );
  assert.equal(literalRelation(exact), "contradicts");
  assert.equal(
    acceptedDecision(exact, {
      pairId: exact.id,
      relation: "supports",
      excerpt: exact.passage.text,
    }),
    "contradicts",
  );
  const quantity = pair(
    "The system is 50% faster.",
    "The system is 10% faster.",
  );
  assert.equal(
    acceptedDecision(quantity, {
      pairId: quantity.id,
      relation: "supports",
      excerpt: quantity.passage.text,
    }),
    "uncertain",
  );
  const paraphrase = pair(
    "Replication is discussed by the authors.",
    "The authors describe replication.",
  );
  assert.equal(
    acceptedDecision(paraphrase, {
      pairId: paraphrase.id,
      relation: "supports",
      excerpt: "invented quote",
    }),
    "uncertain",
  );
  assert.equal(
    acceptedDecision(paraphrase, {
      pairId: paraphrase.id,
      relation: "supports",
      excerpt: paraphrase.passage.text,
    }),
    "supports",
  );
});
test("same DOI and project lineage do not become independent corroboration; abstract method remains unknown", () => {
  const a = pair("A claim", "A result", "a"),
    b = pair("A claim", "Different reporting", "b"),
    c = pair("A claim", "A result", "c"),
    d = pair("A claim", "Independent report", "d");
  const groups = lineageGroups([
    {
      pair: a,
      document: doc(a, "https://publisher.invalid/a", "10.1000/example"),
    },
    {
      pair: b,
      document: doc(b, "https://preprint.invalid/b", "10.1000/example"),
    },
    { pair: c, document: doc(c, "https://mirror.invalid/c") },
    { pair: d, document: doc(d, "https://different.invalid/d") },
  ]);
  assert.equal(groups.get(a.id), groups.get(b.id));
  assert.equal(groups.get(a.id), groups.get(c.id));
  assert.notEqual(groups.get(a.id), groups.get(d.id));
  assert.equal(methodIndicators(a.passage).scope, "abstract-only");
  const methods = methodIndicators({
    ...a.passage,
    text: "A controlled experiment used a dataset, baseline and hardware configuration, with limitations.",
    locator: {
      sourceUrl: "https://example.org/a",
      parser: "readability",
      bodyDigest: "a".repeat(64),
      ordinal: 0,
      kind: "paragraph",
      blockStart: 0,
      blockEnd: 90,
    },
  });
  assert.equal(methods.scope, "reported-method-indicators");
  assert.ok(
    methods.studyDesign &&
      methods.sampleOrDataset &&
      methods.baseline &&
      methods.conditions &&
      methods.limitations,
  );
});

test("matched semantic decision fixture preserves abstention on unsupported numeric and ungrounded claims", () => {
  const cases = [
    {
      p: pair("Replication is discussed.", "The authors describe replication."),
      answer: "supports",
      excerpt: "The authors describe replication.",
      expected: "supports",
    },
    {
      p: pair(
        "The mechanism improves throughput.",
        "The mechanism does not improve throughput.",
      ),
      answer: "supports",
      excerpt: "The mechanism does not improve throughput.",
      expected: "contradicts",
    },
    {
      p: pair("The test is 50% faster.", "The test is 10% faster."),
      answer: "supports",
      excerpt: "The test is 10% faster.",
      expected: "uncertain",
    },
    {
      p: pair(
        "The method applies universally.",
        "The method was tested on one workload.",
      ),
      answer: "qualifies",
      excerpt: "The method was tested on one workload.",
      expected: "qualifies",
    },
    {
      p: pair("Quarks carry color charge.", "The system uses request caching."),
      answer: "unrelated",
      excerpt: "The system uses request caching.",
      expected: "unrelated",
    },
    {
      p: pair(
        "The source establishes causation.",
        "The source discusses correlation.",
      ),
      answer: "supports",
      excerpt: "Invented causal quote.",
      expected: "uncertain",
    },
  ] as const;
  const baseline = cases.filter(
    (c) => literalRelation(c.p) === c.expected,
  ).length;
  const treatment = cases.filter(
    (c) =>
      acceptedDecision(c.p, {
        pairId: c.p.id,
        relation: c.answer,
        excerpt: c.excerpt,
      }) === c.expected,
  ).length;
  assert.equal(baseline, 3);
  assert.equal(treatment, 6);
  console.log(
    "VERIFICATION_PAIR_FIXTURE " +
      JSON.stringify({
        cases: cases.length,
        baseline,
        treatment,
        syntheticModelDecisions: true,
      }),
  );
});

test("independent counterevidence candidates are checked even when extractor omitted them", () => {
  const primary = pair(
    "The benchmark improves inference throughput.",
    "The benchmark improves inference throughput.",
    "main",
  );
  const counter = pair(
    "Unused assertion",
    "In this workload, benchmark inference throughput did not improve.",
    "counter",
  );
  const unrelated = pair(
    "Unused assertion",
    "The authors examine weather patterns.",
    "unrelated",
  );
  const bundle: EvidenceBundle = {
    userId: "owner",
    runId: "run",
    version: 1,
    createdAt: at,
    extraction: "deterministic",
    passages: [primary.passage, counter.passage, unrelated.passage],
    claims: [primary.claim],
    references: [
      {
        id: "ref",
        claimId: primary.claim.id,
        documentId: primary.passage.documentId,
        documentVersion: 1,
        passageId: primary.passage.id,
        relationship: "supports",
        evidenceType: "source-metadata",
        independenceGroupId: "group-main",
        scope: ["source-reported"],
        limitations: [],
      },
    ],
    assessments: [],
    atoms: [],
    evidenceCoverage: 1,
    limitations: [],
  };
  const candidates = selectPairs(bundle, 3);
  assert.ok(candidates.some((p) => p.passage.id === counter.passage.id));
  assert.ok(candidates.some((p) => p.passage.id === primary.passage.id));
  assert.ok(!candidates.some((p) => p.passage.id === unrelated.passage.id));
  assert.ok(selectPairs(bundle, 1).length <= 1);
});
