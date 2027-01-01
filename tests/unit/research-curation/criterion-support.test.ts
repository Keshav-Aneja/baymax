import assert from "node:assert/strict";
import test from "node:test";
import {
  Criterion,
  DocumentInput,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import { ResearchRun } from "@baymax/contracts/research-curation";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import {
  criterionSupport,
  matchesCriterion,
} from "@baymax/research-curation-engine/policies/criterion-support";
const at = "2027-01-01T00:00:00.000Z";
const source = defineSource(
  "u",
  { kind: "manual", name: "Fixture", access: "private" },
  at,
);
const definition = Criterion.parse({
  id: "definition",
  requirement: "Define a quark",
  subject: "a quark",
  relation: "defines",
  conditions: [],
  evidenceKind: "explanation",
});
const capacity = Criterion.parse({
  id: "capacity",
  requirement: "Explain how cache memory limits concurrent requests",
  subject: "cache memory",
  relation: "constrains",
  object: "concurrent requests",
  conditions: [],
  evidenceKind: "explanation",
});
const opportunity = KnowledgeOpportunity.parse({
  id: "op",
  userId: "u",
  profileVersion: 1,
  title: "Fixture",
  topicIds: ["q"],
  candidateDocumentIds: [],
  candidates: [],
  origin: "user_import",
  status: "qualified",
  discoveredAt: at,
  updatedAt: at,
  discoveryReason: "Fixture",
  evidenceIds: [],
  priority: 1,
  estimatedMinutes: 6,
});
const budget = {
  maxDocuments: 12,
  maxIterations: 5,
  maxTokens: 0,
  maxCostMicros: 0,
};
const run = ResearchRun.parse({
  id: "run",
  userId: "u",
  rankingBatchId: "batch",
  profileVersion: 1,
  opportunity,
  status: "analyzing",
  depth: "deep",
  budget,
  usage: budget,
  createdAt: at,
  updatedAt: at,
});
function evidence(text: string) {
  const document = normalizeDocument(
    "u",
    source,
    DocumentInput.parse({
      title: "Fixture",
      canonicalUrl: "https://fixture.invalid/evidence",
      type: "article",
      description: text,
    }),
    at,
  );
  const passages = extractPassages([
    { document, sourceIds: [source.id], score: 1 },
  ]);
  return buildEvidence(
    run,
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
  );
}
test("criterion rule needs a definition or directional relation, not a topic mention", () => {
  assert.equal(
    matchesCriterion(definition, "Quarks are fundamental particles."),
    true,
  );
  assert.equal(
    matchesCriterion(definition, "The paper compares quark mixing matrices."),
    false,
  );
  assert.equal(
    matchesCriterion(definition, "Quarks are not fundamental particles."),
    false,
  );
  assert.equal(
    matchesCriterion(capacity, "The engine reuses cache memory."),
    false,
  );
  assert.equal(
    matchesCriterion(capacity, "Cache memory limits concurrent requests."),
    false,
  );
  assert.equal(
    matchesCriterion(
      capacity,
      "Cache memory limits concurrent requests because each active request occupies space.",
    ),
    true,
  );
  assert.equal(
    matchesCriterion(capacity, "Concurrent requests limit cache memory."),
    false,
  );
});
test("coverage uses exact supported evidence and delivered selection, not retrieval success", () => {
  const supported = evidence("Quarks are fundamental particles.");
  assert.equal(
    criterionSupport(definition, [supported], undefined).state,
    "supported",
  );
  assert.notEqual(
    criterionSupport(definition, [supported], []).state,
    "supported",
  );
  const advanced = evidence("The paper compares quark mixing matrices.");
  assert.notEqual(
    criterionSupport(definition, [advanced], undefined).state,
    "supported",
  );
  const conflict = evidence(
    "Quarks are fundamental particles. Quarks are not fundamental particles.",
  );
  assert.notEqual(
    criterionSupport(definition, [conflict], undefined).state,
    "supported",
  );
});
