import test from "node:test";
import assert from "node:assert/strict";
import {
  discoverCandidates,
  evaluateSource,
  canTransition,
} from "@baymax/knowledge-opportunity-engine/policies/source-intelligence";
import { Document } from "@baymax/contracts/knowledge-opportunities";
const at = "2027-01-01T00:00:00.000Z";
const document = Document.parse({
  id: "document",
  scope: "user:a",
  sourceId: "source",
  version: 1,
  contentHash: "a".repeat(64),
  discoveredAt: at,
  content: {
    canonicalUrl: "https://source.example/paper",
    title: "Database replication",
    type: "research_paper",
    references: [
      "https://citation.example/a",
      "https://citation.example/b",
      "https://source.example/self",
    ],
  },
});
test("citation candidates retain evidence, scope and unknown quality", () => {
  const [candidate] = discoverCandidates("a", [document], at);
  assert.equal(candidate?.origin, "https://citation.example");
  assert.equal(candidate?.evidence.length, 2);
  assert.notEqual(
    candidate?.id,
    discoverCandidates("b", [document], at)[0]?.id,
  );
  const evaluation = evaluateSource(
    { sourceId: "source", topic: "replication" },
    [document],
    [],
    at,
  );
  assert.equal(evaluation.relevantDocuments, 1);
  assert.equal(evaluation.confidence, "limited");
  assert.ok(evaluation.unverified.includes("accuracy"));
  assert.equal(
    evaluateSource(
      { sourceId: "source", topic: "astrophysics" },
      [document],
      [],
      at,
    ).confidence,
    "insufficient",
  );
  assert.equal(canTransition("candidate", "active"), false);
  assert.equal(canTransition("trial", "active"), true);
});
