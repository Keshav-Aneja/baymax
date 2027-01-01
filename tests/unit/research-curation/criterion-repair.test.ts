import assert from "node:assert/strict";
import test from "node:test";
import { planSearchGroups } from "@baymax/knowledge-opportunity-engine/policies/query-plan";
import { extractPassages } from "@baymax/research-curation-engine/policies/passages";
import { extractClaims } from "@baymax/research-curation-engine/policies/extraction";
import { buildEvidence } from "@baymax/research-curation-engine/policies/evidence";
import {
  initialCriterionGaps,
  repairChoice,
  settleCriterion,
  consecutiveZeroGain,
  criterionEvidence,
} from "@baymax/research-curation-engine/policies/criterion-repair";
import { criterionSupport } from "@baymax/research-curation-engine/policies/criterion-support";
import {
  at,
  context,
  plan,
  doc,
  run,
  source,
} from "../../support/learning-engine/targeted-fixture.ts";

function bundle(text: string, path: string) {
  const passages = extractPassages([
    { document: doc(text, path), sourceIds: [source.id], score: 1 },
  ]);
  return buildEvidence(
    run(),
    passages,
    extractClaims(passages),
    "deterministic",
    [],
    at,
  );
}
test("repaired criterion requires its scoped mechanism, not any topical paper", () => {
  const p = plan(),
    r = run(),
    groups = planSearchGroups(p, context);
  const primary = bundle("Cache memory is reused between requests.", "primary");
  const gaps = initialCriterionGaps(r, p, groups, primary, context, at);
  assert.equal(gaps.length, 1);
  const choice = repairChoice({
    run: r,
    plan: p,
    groups,
    primary,
    gaps,
    actions: [],
    visited: [],
    context,
    at,
    documentLimit: 1,
    minimumPriority: 0.2,
  });
  assert.equal(choice.kind, "action");
  if (choice.kind !== "action") return;
  const criterion = p.facets[0]?.criteria[0];
  assert.ok(criterion);
  const incorrect = settleCriterion(
    choice.action,
    criterion,
    primary,
    gaps,
    bundle("A network bug interrupts connections.", "bug"),
    choice.gap,
    at,
    1,
    false,
  );
  assert.equal(incorrect.action.gain, 0);
  assert.equal(incorrect.gap.status, "unresolvable");
  const correct = settleCriterion(
    choice.action,
    criterion,
    primary,
    gaps,
    bundle(
      "Cache memory limits concurrent requests because every request consumes fixed memory.",
      "correct",
    ),
    choice.gap,
    at,
    1,
    false,
  );
  assert.equal(correct.action.gain, 1);
  assert.equal(correct.gap.status, "resolved");
  assert.equal(
    criterionSupport(
      criterion,
      criterionEvidence(primary, [incorrect.gap]),
      undefined,
    ).state,
    "uncertain",
  );
  assert.equal(
    consecutiveZeroGain([
      incorrect.action,
      { ...incorrect.action, ordinal: 2 },
    ]),
    2,
  );
});

test("a resumed repair uses one distinct alternate, stops after two zero gains, and leaves unmastered preparation alone", () => {
  const p = plan(),
    r = run(),
    groups = planSearchGroups(p, context);
  const direct = doc("Cache memory is used by a server.", "direct");
  r.opportunity.candidates = [
    {
      documentId: direct.id,
      documentVersion: direct.version,
      sourceIds: [source.id],
      score: 0.8,
      methods: ["direct-reference"],
    },
  ];
  const primary = bundle(
    "Cache memory is reused between requests.",
    "restart-primary",
  );
  const gaps = initialCriterionGaps(r, p, groups, primary, context, at);
  const initial = {
    run: r,
    plan: p,
    groups,
    primary,
    gaps,
    actions: [],
    visited: [],
    context,
    at,
    documentLimit: 1,
    minimumPriority: 0.2,
  };
  const first = repairChoice(initial);
  assert.equal(first.kind, "action");
  if (first.kind !== "action") return;
  assert.equal(first.action.strategy, "primary");
  const criterion = p.facets[0]?.criteria[0];
  assert.ok(criterion);
  const wrong = bundle("Cache memory is present in systems.", "wrong");
  const missed = settleCriterion(
    first.action,
    criterion,
    primary,
    gaps,
    wrong,
    first.gap,
    at,
    1,
    false,
  );
  const next = repairChoice({
    ...initial,
    gaps: [missed.gap],
    actions: [missed.action],
    visited: [{ documentId: direct.id, documentVersion: direct.version }],
  });
  assert.equal(next.kind, "action");
  if (next.kind !== "action") return;
  assert.equal(next.action.strategy, "alternate");
  assert.notEqual(next.action.actionKey, first.action.actionKey);
  assert.notEqual(next.gap.id, first.gap.id);
  const missedAgain = settleCriterion(
    next.action,
    criterion,
    primary,
    [missed.gap],
    wrong,
    next.gap,
    at,
    1,
    false,
  );
  const stopped = repairChoice({
    ...initial,
    gaps: [missed.gap, missedAgain.gap],
    actions: [missedAgain.action, missed.action],
  });
  assert.equal(stopped.kind, "stop");
  if (stopped.kind === "stop")
    assert.equal(stopped.detail, "two-consecutive-zero-gain-actions");
  const needsPrep = {
    ...p,
    facets: p.facets.map((f) => ({
      ...f,
      confirmedPrerequisiteConceptIds: ["network"],
    })),
  };
  const preparedGaps = initialCriterionGaps(
    r,
    needsPrep,
    groups,
    primary,
    context,
    at,
  );
  assert.equal(preparedGaps[0]?.retrievable, false);
  assert.equal(
    repairChoice({ ...initial, plan: needsPrep, gaps: preparedGaps }).kind,
    "stop",
  );
});

test("a failed follow-up retains adverse passages without admitting teaching atoms", () => {
  const p = plan("Define cache memory"),
    r = run();
  const criterion = p.facets[0]?.criteria[0];
  assert.ok(criterion);
  const primary = bundle("Cache memory is storage.", "positive");
  const conflicting = bundle("Cache memory is not storage.", "negative");
  const gap = {
    id: "adverse",
    userId: r.userId,
    runId: r.id,
    type: "evidence" as const,
    question: "Find evidence",
    query: "cache memory",
    claimIds: [],
    importance: 1,
    estimatedInformationGain: 0.5,
    estimatedCost: 1,
    priority: 0.5,
    blocking: false,
    retrievable: true,
    status: "unresolvable" as const,
    documentLimit: 1,
    updatedAt: at,
    followup: conflicting,
  };
  const bundles = criterionEvidence(primary, [gap]);
  assert.equal(bundles[1]?.atoms.length, 0);
  assert.ok(bundles[1]?.passages.length);
  assert.notEqual(
    criterionSupport(criterion, bundles, undefined).state,
    "supported",
  );
});
