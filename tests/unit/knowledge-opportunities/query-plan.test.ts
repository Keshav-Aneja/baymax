import assert from "node:assert/strict";
import test from "node:test";
import { validSearchGroups } from "@baymax/contracts/knowledge-opportunities";
import { planSearchGroups } from "@baymax/knowledge-opportunity-engine/policies/query-plan";
import {
  potentialScore,
  rankForGroup,
} from "@baymax/knowledge-opportunity-engine/policies/answerability";
import {
  context,
  plan,
  doc,
  source,
} from "../../support/learning-engine/targeted-fixture.ts";

test("targeted group includes requested relation, stable alias, and no time-only retrieval", () => {
  const p = plan();
  const groups = planSearchGroups(p, context);
  assert.equal(groups.length, 1);
  assert.ok(validSearchGroups(p, groups));
  assert.equal(groups[0]?.primary, "cache memory limit concurrent requests");
  assert.equal(groups[0]?.alternate, "Cache storage limit concurrent requests");
  assert.deepEqual(planSearchGroups(p, context, 0), []);
  assert.deepEqual(
    planSearchGroups(
      plan("Explain how cache memory limits concurrent requests", 1),
      context,
    ),
    [],
  );
  assert.deepEqual(
    planSearchGroups(p, {
      ...context,
      profile: { ...context.profile, version: 2 },
    }),
    [],
  );
  assert.equal(
    validSearchGroups(
      p,
      groups.map((g) => ({ ...g, criterionIds: ["missing"] })),
    ),
    false,
  );
});
test("a bounded provisional discovery hint never becomes a learner promise", () => {
  const p = plan("Explain latency, throughput and cost in systems", 6);
  assert.equal(p.planningState, "needs-clarification");
  assert.equal(p.sessionFacetIds.length, 0);
  const groups = planSearchGroups(p, context);
  assert.ok(groups.length > 0 && groups.length <= 2);
  assert.ok(validSearchGroups(p, groups));
  assert.ok(groups.every((g) => g.purpose === "foundation"));
});

test("answerability arithmetic and full relation beats title-only specialist distractor", () => {
  assert.ok(
    Math.abs(
      potentialScore({
        subject: 1,
        relation: 1,
        requestedRole: 1,
        levelFit: 1,
        sourceFit: 1,
        baseScore: 0.6,
      }) - 0.98,
    ) < 1e-9,
  );
  assert.ok(
    Math.abs(
      potentialScore({
        subject: 1,
        relation: 0,
        requestedRole: 0,
        levelFit: 0,
        sourceFit: 0.5,
        baseScore: 1,
      }) - 0.4,
    ) < 1e-9,
  );
  const p = plan(),
    group = planSearchGroups(p, context)[0];
  assert.ok(group);
  const correct = doc(
    "Cache memory limits concurrent requests because each request consumes memory.",
    "correct",
  );
  const advanced = doc(
    "We study a new architecture for cache memory.",
    "advanced",
    "Advanced generalized cache memory",
  );
  const unrelated = doc(
    "Network packets are dropped on timeout.",
    "unrelated",
    "Network",
  );
  const items = [advanced, correct, unrelated].map((document) => ({
    document,
    sourceIds: [source.id],
    score: document.id === correct.id ? 0.3 : 1,
  }));
  for (const order of [items, [...items].reverse()]) {
    const ranked: ReturnType<typeof rankForGroup> = rankForGroup(
      order,
      group,
      p,
      context,
      true,
    );
    assert.equal(ranked[0]?.item.document.id, correct.id);
    assert.ok(!ranked.some((c) => c.item.document.id === unrelated.id));
  }
});
