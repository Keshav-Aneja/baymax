import assert from "node:assert/strict";
import test from "node:test";
import { DocumentInput } from "@baymax/contracts/knowledge-opportunities";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";

const at = "2027-01-01T00:00:00.000Z";

test("queue evidence distinguishes hedged and scoped factual statements", () => {
  const source = defineSource(
    "u",
    { kind: "manual", name: "Queue notes", access: "private" },
    at,
  );
  const document = normalizeDocument(
    "u",
    source,
    DocumentInput.parse({
      title: "Queue delivery notes",
      canonicalUrl: "https://queue.invalid/notes",
      type: "research_paper",
      description:
        "A queue may redeliver a message. In this queue, an expired acknowledgement deadline triggers another delivery of the same message.",
    }),
    at,
  );
  const claims = extractClaims(
    extractPassages([{ document, sourceIds: [source.id], score: 1 }]),
  ).claims;
  assert.equal(
    claims.find(
      (claim) => claim.statement === "A queue may redeliver a message.",
    )?.kind,
    "hypothesis",
  );
  assert.equal(
    claims.find(
      (claim) =>
        claim.statement ===
        "In this queue, an expired acknowledgement deadline triggers another delivery of the same message.",
    )?.kind,
    "factual",
  );
});
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  DiscoveryMatch,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import {
  QuestionResult,
  RankRequest,
  RankingDecision,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import type { KnowledgeRepository } from "@baymax/knowledge-opportunity-engine/ports";
import { planLearning } from "@baymax/knowledge-opportunity-engine/policies/learning";
import { matchScore } from "@baymax/knowledge-opportunity-engine/policies/discovery";
import { qualifyMatches } from "@baymax/knowledge-opportunity-engine/policies/qualification";
import { buildBrief } from "@baymax/research-curation-engine/policies/brief";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import { synthesize } from "@baymax/research-curation-engine/policies/synthesis";
import {
  identifyGaps,
  makeGapReport,
} from "@baymax/research-curation-engine/policies/gaps";
import { curateKnowledge } from "@baymax/research-curation-engine/policies/curation";
import { critiquePackage } from "@baymax/research-curation-engine/policies/critic";
import { relevanceTarget } from "@baymax/research-curation-engine/policies/relevance";

const goal =
  "Explain what quarks are, why isolated quarks are not observed, and the experimental evidence for them.";
const context = LearnerContext.parse({
  contractVersion: 7,
  profile: {
    userId: "u",
    version: 1,
    updatedAt: at,
    preferences: [],
    goals: [],
    knowledge: [],
    behaviour: [],
    context: [],
    exploration: [],
  },
  topics: [
    {
      id: "q",
      label: "Understanding quarks",
      kind: "concept",
      aliases: ["quark", "quarks", "flavor", "color charge"],
    },
  ],
  evidenceIds: [],
  effective: {
    interests: [],
    exclusions: [],
    goals: [
      {
        topicId: "q",
        mode: "mastery",
        objective: goal,
        status: "active",
        evidenceIds: ["goal"],
        updatedAt: at,
      },
    ],
    sources: [],
    content: {
      depth: {
        value: "introductory",
        evidenceIds: ["preference"],
        updatedAt: at,
      },
    },
    behaviour: [],
    knowledge: [],
    knowledgeGaps: [],
    context: [],
    focusPriorities: [],
    learningBudgetMinutes: 60,
    exploration: [],
    explorationBudget: { percent: 10, editionSize: 3, evidenceIds: [] },
  },
});
const opportunity = KnowledgeOpportunity.parse({
  id: "op",
  userId: "u",
  profileVersion: 1,
  title: "Understanding quarks",
  topicIds: ["q"],
  candidateDocumentIds: [],
  candidates: [],
  origin: "user_import",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "Synthetic fixture",
  evidenceIds: [],
  priority: 0.8,
  estimatedMinutes: 6,
});
const budget = {
  maxDocuments: 6,
  maxIterations: 3,
  maxTokens: 0,
  maxCostMicros: 0,
};
const ranking = RankingDecision.parse({
  opportunityId: "op",
  profileVersion: 1,
  policyVersion: "test",
  stage: "pre_research",
  componentScores: {
    relevance: 1,
    novelty: 1,
    learningValue: 1,
    evidenceQuality: 1,
    transferability: 1,
    practicalValue: 1,
    timeliness: 1,
  },
  overallScore: 1,
  reasons: ["fixture"],
  decision: "research",
  researchDepth: "deep",
});
const source = defineSource(
  "u",
  { kind: "manual", name: "Synthetic notes", access: "private" },
  at,
);
function makeRun(id: string, depth: "light" | "standard" | "deep") {
  return ResearchRun.parse({
    id,
    userId: "u",
    rankingBatchId: "batch",
    profileVersion: 1,
    opportunity,
    status: "curating",
    depth,
    budget,
    usage: budget,
    createdAt: at,
    updatedAt: at,
  });
}
function makeDocument(
  title: string,
  description: string,
  url: string,
  discoveryOnly = false,
) {
  return normalizeDocument(
    "u",
    source,
    DocumentInput.parse({
      title,
      canonicalUrl: url,
      type: "research_paper",
      description,
      ...(discoveryOnly ? { discoveryOnly: true } : {}),
    }),
    at,
  );
}
function evaluate(
  description: string,
  depth: "light" | "standard" | "deep" = "deep",
  id = "run-1",
  maxMinutes = 60,
  stableSelection = false,
) {
  const run = makeRun(id, depth);
  const brief = buildBrief(run, context, at);
  const document = makeDocument(
    "Flavor study",
    description,
    "https://quarks.invalid/study",
  );
  const retrieved = { document, sourceIds: [source.id], score: 1 };
  const results = brief.plan.questions.map((question) =>
    QuestionResult.parse({
      userId: "u",
      runId: run.id,
      questionId: question.id,
      status: "retrieved",
      documentLimit: 1,
      documents: [retrieved],
      updatedAt: at,
    }),
  );
  const passages = extractPassages([retrieved]);
  const bundle = buildEvidence(
    run,
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
  );
  const generated = synthesize(
    run,
    bundle,
    context.topics,
    ranking,
    at,
    RankRequest.parse({}),
  );
  const synthesis = {
    ...generated,
    unresolvedClaimIds: [],
    postRanking: { ...generated.postRanking, overallScore: 1 },
  };
  const input = {
    context,
    opportunities: [opportunity],
    eligibleIds: [opportunity.id],
    prerequisites: [],
    evaluations: [],
  };
  const gaps = identifyGaps(run, brief, results, bundle, synthesis, input, at);
  const report = makeGapReport(run, gaps, bundle, "complete", at);
  const value = curateKnowledge(
    "package",
    [{ run, brief, synthesis, report, bundles: [bundle] }],
    input,
    { runIds: [run.id], maxMinutes, mode: "mastery" },
    at,
    stableSelection,
  );
  const reasons = critiquePackage(
    value,
    [bundle],
    at,
    new Map([[run.id, relevanceTarget(run, brief, context.topics)]]),
  );
  return { run, brief, bundle, gaps, report, value, reasons };
}

test("focus collision displaces explicit intent while the brief recovers the goal", () => {
  const objective = "Explain what quarks are and why they cannot be isolated.";
  const focused = LearnerContext.parse({
    ...context,
    effective: {
      ...context.effective,
      focusPriorities: ["q"],
      goals: [{ ...context.effective.goals[0], objective }],
    },
  });
  const plan = planLearning(focused, { maxMinutes: 60, maxIntents: 5 }, [], at);
  assert.equal(
    plan.intents[0]?.objective,
    "Advance current focus: Understanding quarks",
  );
  assert.equal(
    buildBrief(makeRun("focus", "deep"), focused, at).objective,
    objective,
  );
});

test("discovery-only leads consume all five qualification slots", async () => {
  const titles = ["mixing", "spectroscopy", "fits", "masses", "symmetries"].map(
    (suffix) => `Understanding quarks ${suffix}`,
  );
  const docs = titles.map((title, index) =>
    makeDocument(
      title,
      "Discovery lead",
      `https://quarks.invalid/lead-${index}`,
      true,
    ),
  );
  const intro = makeDocument(
    "Basic particle physics",
    "Quarks are fundamental particles.",
    "https://quarks.invalid/intro",
  );
  const hits = [...docs, intro].map((document) =>
    DiscoveryMatch.parse({
      document,
      score: matchScore("Understanding quarks", document, true),
      methods: ["full-text"],
      sourceIds: [source.id],
      relatedDocumentIds: [],
      overlappingDocumentIds: [],
    }),
  );
  // This policy only calls sourceNames; unexpected repository access must fail.
  const store = new Proxy({} as KnowledgeRepository, {
    get(_target, key) {
      if (key === "sourceNames") return async () => [source.definition.name];
      throw new Error(`Unexpected repository access: ${String(key)}`);
    },
  });
  const all = await qualifyMatches(store, context, hits, ["q"], 5);
  assert.deepEqual(
    all.map((candidate) => candidate.documentId),
    docs.map((document) => document.id),
  );
  const withoutLeads = await qualifyMatches(
    store,
    context,
    hits.slice(5),
    ["q"],
    5,
  );
  assert.deepEqual(
    withoutLeads.map((candidate) => candidate.documentId),
    [intro.id],
  );
});

const mixing =
  "The paper compares quark mixing matrices under a flavor symmetry.";
test("topical mixing evidence falsely clears all questions and critic", () => {
  const topical = evaluate(mixing);
  assert.equal(topical.gaps.filter((gap) => gap.questionId).length, 0);
  assert.equal(topical.value.quality, "qualified");
  assert.deepEqual(topical.reasons, []);
  const unrelated = evaluate(
    "The paper compares transport matrices for a traffic forecast.",
  );
  assert.equal(unrelated.gaps.filter((gap) => gap.questionId).length, 3);
  assert.equal(unrelated.value.quality, "blocked");
});

test("research effort determines atom difficulty and learning time", () => {
  const observed = (["light", "standard", "deep"] as const).map((depth) => {
    const { value } = evaluate(mixing, depth);
    return [
      value.sequence[0]?.atom.difficulty,
      value.sequence[0]?.estimatedMinutes,
    ];
  });
  assert.deepEqual(observed, [
    ["introductory", 2],
    ["intermediate", 4],
    ["technical", 6],
  ]);
});

test("equal eligible statements are selected by run-dependent IDs", (t) => {
  const definition = "Quarks are fundamental particles.";
  const distributions = [
    [definition, mixing],
    [mixing, definition],
  ].map((sentences) => {
    const counts = new Map<string, number>();
    for (let index = 1; index <= 100; index++) {
      const { value } = evaluate(
        sentences.join(" "),
        "deep",
        `run-${index}`,
        6,
      );
      const statement = value.sequence[0]?.claims[0]?.statement;
      assert.ok(statement === definition || statement === mixing);
      counts.set(statement, (counts.get(statement) ?? 0) + 1);
    }
    assert.ok((counts.get(definition) ?? 0) > 0);
    assert.ok((counts.get(mixing) ?? 0) > 0);
    return Object.fromEntries(counts);
  });
  t.diagnostic(
    `Selection counts by sentence order: ${JSON.stringify(distributions)}`,
  );
  assert.deepEqual(distributions[0], distributions[1]);
});

test("candidate tie selection is independent of run IDs and sentence order", () => {
  const definition = "Quarks are fundamental particles.";
  const selected = new Set<string>();
  for (const sentences of [
    [definition, mixing],
    [mixing, definition],
  ])
    for (let i = 1; i <= 100; i++) {
      const result = evaluate(sentences.join(" "), "deep", "run-" + i, 6, true);
      const first = result.value.sequence[0]?.claims[0]?.statement;
      assert.ok(first);
      selected.add(first);
    }
  assert.equal(selected.size, 1);
});
