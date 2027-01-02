import { createHash } from "node:crypto";
import type { Document } from "@baymax/contracts/knowledge-opportunities";
import { suspicious } from "@baymax/contracts/knowledge-opportunities/evidence-text";
import type {
  EvidenceBundle,
  EvidencePassage,
  ResearchClaim,
  PairDecision,
  PairVerification,
  MethodIndicators,
  SemanticRelation,
} from "@baymax/contracts/research-curation";
import {
  evidenceId,
  normalizeAssertion,
  matchesOriginal,
} from "../evidence/passages.policy.ts";
import { explicitOpposition } from "../evidence/polarity.policy.ts";
export type Pair = {
  id: string;
  claim: ResearchClaim;
  passage: EvidencePassage;
};
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function selectPairs(bundle: EvidenceBundle, limit: number): Pair[] {
  const claims = new Map(
    bundle.claims
      .filter((c) => c.kind === "factual" && !suspicious(c.statement))
      .map((c) => [c.id, c]),
  );
  const passages = new Map(
    bundle.passages
      .filter(
        (p) =>
          !p.quarantined && p.field === "description" && !suspicious(p.text),
      )
      .map((p) => [p.id, p]),
  );
  // Prioritize explicit conflicts and preserve proposed evidence; independently inspect a
  // bounded related passage omitted by the extractor for each claim. No new retrieval authority.
  const ordered = [...bundle.references].sort(
    (a, b) =>
      Number(b.relationship === "contradicts") -
        Number(a.relationship === "contradicts") || a.id.localeCompare(b.id),
  );
  const proposed: Pair[] = [];
  const known = new Set<string>();
  for (const ref of ordered) {
    const claim = claims.get(ref.claimId),
      passage = passages.get(ref.passageId);
    if (
      !claim ||
      !passage ||
      ref.documentId !== passage.documentId ||
      ref.documentVersion !== passage.documentVersion
    )
      continue;
    const id = evidenceId("verify-pair", [claim.id, passage.id]);
    if (known.has(id)) continue;
    known.add(id);
    proposed.push({ id, claim, passage });
  }
  const stop = new Set([
    "that",
    "this",
    "with",
    "from",
    "have",
    "were",
    "will",
    "about",
    "which",
    "their",
    "there",
    "these",
    "those",
    "using",
    "source",
    "study",
    "authors",
    "reported",
  ]);
  const terms = (text: string) =>
    new Set(
      (text.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter(
        (t) => !stop.has(t),
      ),
    );
  const candidateTerms = [...passages.values()].map((p) => ({
    p,
    terms: terms(p.text),
  }));
  const counter: Pair[] = [];
  for (const claim of claims.values()) {
    if (counter.length >= Math.ceil(limit / 3)) break;
    const words = terms(claim.statement);
    if (words.size < 2) continue;
    const alternate = candidateTerms
      .filter(
        ({ p }) => !known.has(evidenceId("verify-pair", [claim.id, p.id])),
      )
      .map(({ p, terms }) => ({
        p,
        score: [...words].filter((w) => terms.has(w)).length,
      }))
      .filter(({ score }) => score >= 2)
      .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id))[0]?.p;
    if (alternate)
      counter.push({
        id: evidenceId("verify-pair", [claim.id, alternate.id]),
        claim,
        passage: alternate,
      });
  }
  const output = new Map<string, Pair>();
  const add = (pair: Pair) => {
    if (output.size < limit) output.set(pair.id, pair);
  };
  for (const pair of proposed.filter(
    (p) => literalRelation(p) === "contradicts",
  ))
    add(pair);
  for (const pair of proposed
    .filter((p) => literalRelation(p) !== "contradicts")
    .slice(0, Math.max(0, limit - output.size - counter.length)))
    add(pair);
  for (const pair of counter) add(pair);
  for (const pair of proposed) add(pair);
  return [...output.values()];
}
export function fingerprint(pair: Pair, document: Document, identity: string) {
  return digest([
    identity,
    pair.claim.statement,
    pair.passage.documentId,
    pair.passage.documentVersion,
    pair.passage.scope,
    pair.passage.field,
    pair.passage.start,
    pair.passage.end,
    pair.passage.text,
    pair.passage.locator,
    document.contentHash,
  ]);
}
export function currentPair(pair: Pair, document: Document | undefined) {
  return Boolean(
    document &&
    !document.content.discoveryOnly &&
    document.content.access !== "restricted" &&
    !pair.passage.quarantined &&
    !suspicious(pair.passage.text) &&
    matchesOriginal(pair.passage, document),
  );
}
function origin(document: Document) {
  if (document.content.doi) return "doi:" + document.content.doi.toLowerCase();
  try {
    const url = new URL(document.content.canonicalUrl);
    if (url.hostname === "github.com") {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2)
        return "github:" + parts.slice(0, 2).join("/").toLowerCase();
    }
    url.hash = "";
    for (const key of [...url.searchParams.keys()])
      if (/^utm_|^(ref|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return document.id;
  }
}
export function lineageGroups(
  pairs: readonly { pair: Pair; document: Document }[],
) {
  // Union independently matching lineage signals, including exact mirrored source wording.
  const groups = pairs.map((_, i) => i);
  const root = (i: number): number => {
    const parent = groups[i];
    return parent === undefined || parent === i ? i : root(parent);
  };
  const keys = new Map<string, number>();
  for (const [i, { pair, document }] of pairs.entries()) {
    const identities = [
      origin(document),
      "text:" + normalizeAssertion(pair.passage.text),
      ...(pair.passage.locator
        ? ["body:" + pair.passage.locator.bodyDigest]
        : []),
    ];
    for (const key of identities) {
      const prior = keys.get(key);
      if (prior === undefined) keys.set(key, i);
      else groups[root(i)] = root(prior);
    }
  }
  return new Map(
    pairs.map(({ pair, document }, i) => [
      pair.id,
      evidenceId("lineage", [pairs[root(i)]?.document.id ?? document.id]),
    ]),
  );
}
export function methodIndicators(passage: EvidencePassage): MethodIndicators {
  if (!passage.locator)
    return {
      studyDesign: false,
      sampleOrDataset: false,
      baseline: false,
      conditions: false,
      limitations: false,
      scope: "abstract-only",
    };
  const text = passage.text;
  return {
    studyDesign:
      /\b(randomi[sz]ed|observational|controlled experiment|case study|ablation|benchmark|simulation|methodology)\b/i.test(
        text,
      ),
    sampleOrDataset:
      /\b(sample size|participants|dataset|n\s*=\s*\d+|test cases|requests)\b/i.test(
        text,
      ),
    baseline:
      /\b(baseline|control group|compared (?:with|to)|comparison)\b/i.test(
        text,
      ),
    conditions:
      /\b(hardware|configuration|workload|temperature|confidence interval|conditions|version)\b/i.test(
        text,
      ),
    limitations:
      /\b(limitation|limited to|not generaliz|uncertaint|confound|assumption)\w*/i.test(
        text,
      ),
    scope: "reported-method-indicators",
  };
}
export function literalRelation(pair: Pair): SemanticRelation {
  const claim = normalizeAssertion(pair.claim.statement),
    text = normalizeAssertion(pair.passage.text);
  if (claim === text) return "supports";
  if (explicitOpposition(claim, text)) return "contradicts";
  return "uncertain";
}
function numbers(text: string): string[] {
  return text.match(/\b\d+(?:\.\d+)?%?/g) ?? [];
}
export function acceptedDecision(
  pair: Pair,
  decision: PairDecision | undefined,
): SemanticRelation {
  const literal = literalRelation(pair);
  if (literal !== "uncertain") return literal;
  if (
    !decision ||
    decision.pairId !== pair.id ||
    !decision.excerpt ||
    !pair.passage.text.includes(decision.excerpt) ||
    suspicious(decision.excerpt)
  )
    return "uncertain";
  if (decision.relation === "supports") {
    // A model must not make a numeric claim stronger than the cited excerpt.
    if (
      numbers(pair.claim.statement).some(
        (value) => !numbers(decision.excerpt).includes(value),
      )
    )
      return "uncertain";
    const negative = (value: string) =>
      /\b(not|never|cannot|no)\b/i.test(value);
    if (negative(pair.claim.statement) !== negative(decision.excerpt))
      return "uncertain";
  }
  return decision.relation;
}
export function makePairVerification(
  pair: Pair,
  document: Document | undefined,
  identity: string,
  lineage: string,
  decision?: PairDecision,
): PairVerification {
  const current = document && currentPair(pair, document);
  const literal = literalRelation(pair);
  const relation = current ? acceptedDecision(pair, decision) : "uncertain";
  return {
    pairId: pair.id,
    claimId: pair.claim.id,
    passageId: pair.passage.id,
    documentId: pair.passage.documentId,
    documentVersion: pair.passage.documentVersion,
    fingerprint: document
      ? fingerprint(pair, document, identity)
      : digest([identity, pair.id, "unavailable"]),
    relation,
    method: !current
      ? "unassessed"
      : literal !== "uncertain"
        ? "literal"
        : relation !== "uncertain"
          ? "semantic"
          : "unassessed",
    lineage,
    status: current ? "current" : "needs-review",
    methods: current
      ? methodIndicators(pair.passage)
      : {
          studyDesign: false,
          sampleOrDataset: false,
          baseline: false,
          conditions: false,
          limitations: false,
          scope: "not-assessed",
        },
  };
}
