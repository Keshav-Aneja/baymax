import test from "node:test";
import assert from "node:assert/strict";
import {
  ftsExpression,
  documentIdentities,
  similarTitles,
} from "@baymax/knowledge-opportunity-engine/policies/discovery";
import {
  defineSource,
  normalizeDocument,
} from "@baymax/knowledge-opportunity-engine/policies/sources";

test("FTS expression is built only from safe tokens and DOI identity is canonical", () => {
  assert.equal(ftsExpression('Raft" OR * (foo)'), '"raft"* OR "or"* OR "foo"*');
  const at = "2027-01-01T00:00:00.000Z",
    source = defineSource(
      "u",
      { name: "papers", kind: "manual", access: "public" },
      at,
    );
  const doc = normalizeDocument(
    "u",
    source,
    {
      canonicalUrl: "https://example.org/a",
      title: "Reliable database replication",
      type: "research_paper",
      doi: "10.1234/TEST",
      access: "public",
      authors: [],
      references: [],
    },
    at,
  );
  assert.ok(documentIdentities(doc).includes("doi:10.1234/test"));
  const other = {
    ...doc,
    id: "other",
    content: { ...doc.content, title: "Reliable database replication guide" },
  };
  assert.equal(similarTitles(doc, other), true);
});
