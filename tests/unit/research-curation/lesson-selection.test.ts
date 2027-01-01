import assert from "node:assert/strict";
import test from "node:test";
import {
  selectLesson,
  prepareLesson,
  chooseUnits,
  validSelection,
} from "@baymax/research-curation-engine/policies/lesson-selection";
import { critiqueLesson } from "@baymax/research-curation-engine/policies/lesson-critic";
import {
  blockedProjection,
  publicLesson,
} from "@baymax/research-curation-engine/policies/lesson-handoff";
import { reviewedMaterialRevision } from "@baymax/research-curation-engine/policies/reviewed-unit";
import { at } from "../../support/learning-engine/targeted-fixture.ts";
import { lessonFixture } from "../../support/learning-engine/lesson-fixture.ts";

test("whole reviewed definition and mechanism fit, partial under short budget, no check is blocked", () => {
  const { candidate, input, request } = lessonFixture();
  assert.equal(candidate.materials.length, 2);
  const full = selectLesson("package", [candidate], input, request, at);
  assert.equal(full.decisions[0]?.verdict.status, "ready");
  assert.equal(full.package.estimatedMinutes, 4);
  assert.equal(full.package.sequence.length, 2);
  const completed = {
    ...candidate,
    run: { ...candidate.run, status: "completed" as const },
  };
  assert.equal(
    critiqueLesson(full.package, full.decisions, [completed], input, at).valid,
    true,
  );
  const short = selectLesson(
    "partial",
    [candidate],
    input,
    { ...request, maxMinutes: 2 },
    at,
  );
  assert.equal(short.decisions[0]?.verdict.status, "partial");
  assert.equal(short.package.sequence.length, 1);
  assert.equal(short.package.estimatedMinutes, 2);
  assert.equal(
    critiqueLesson(short.package, short.decisions, [completed], input, at)
      .valid,
    true,
  );
  const projected = blockedProjection(short.package);
  assert.deepEqual(projected.sequence, []);
  assert.equal(projected.estimatedMinutes, 0);
  assert.equal(projected.quality, "blocked");
  const empty = selectLesson(
    "blocked",
    [{ ...candidate, materials: [] }],
    input,
    request,
    at,
  );
  assert.equal(empty.decisions[0]?.verdict.status, "blocked");
  assert.equal(empty.package.sequence.length, 0);
});

test("100 ID permutations retain the reviewed definition; difficulty is independent of research depth", () => {
  const levels = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const depth = i % 3 === 0 ? "light" : i % 3 === 1 ? "standard" : "deep";
    const { candidate, input, request } = lessonFixture(
      "tie-" + i,
      "Define cache memory",
      depth,
    );
    const result = selectLesson(
      "pkg-" + i,
      [candidate],
      input,
      { ...request, maxMinutes: 2 },
      at,
    );
    assert.equal(result.decisions[0]?.verdict.status, "ready");
    assert.equal(result.package.sequence.length, 1);
    assert.match(
      result.package.sequence[0]?.claims[0]?.statement ?? "",
      /^Cache memory is temporary storage/,
    );
    levels.add(result.package.sequence[0]?.atom.difficulty ?? "missing");
  }
  assert.deepEqual([...levels], ["introductory"]);
});

test("altered links, revision, scope, cycle, and one failing run cannot be ready", () => {
  const { candidate, input, request } = lessonFixture();
  const m = candidate.materials[0];
  assert.ok(m);
  const wrong = {
    ...m,
    links: m.links.map((l) => ({ ...l, referenceIds: ["missing"] })),
  };
  const invalid = {
    ...wrong,
    contentRevision: reviewedMaterialRevision(wrong),
  };
  const blocked = selectLesson(
    "bad",
    [{ ...candidate, materials: [invalid] }],
    input,
    request,
    at,
  );
  assert.equal(blocked.decisions[0]?.verdict.status, "blocked");
  const full = selectLesson("valid", [candidate], input, request, at);
  const changed = {
    ...candidate,
    run: { ...candidate.run, status: "completed" as const },
    materials: [
      { ...m, body: m.body + " New text." },
      ...candidate.materials.slice(1),
    ],
  };
  assert.equal(
    critiqueLesson(full.package, full.decisions, [changed], input, at).valid,
    false,
  );
  const other = { ...m, ownerId: "other" };
  assert.equal(
    selectLesson(
      "wrong-owner",
      [
        {
          ...candidate,
          materials: [
            { ...other, contentRevision: reviewedMaterialRevision(other) },
          ],
        },
      ],
      input,
      request,
      at,
    ).decisions[0]?.verdict.status,
    "blocked",
  );
  const cycle = candidate.materials.map((material, i) => {
    const next = candidate.materials[1 - i];
    assert.ok(next);
    const v = { ...material, afterMaterialIds: [next.id] };
    return { ...v, contentRevision: reviewedMaterialRevision(v) };
  });
  assert.equal(
    selectLesson(
      "cycle",
      [{ ...candidate, materials: cycle }],
      input,
      request,
      at,
    ).decisions[0]?.verdict.status,
    "blocked",
  );
  const second = lessonFixture("second", "Define cache memory");
  const multi = selectLesson(
    "both",
    [candidate, { ...second.candidate, materials: [] }],
    {
      ...input,
      opportunities: [
        candidate.run.opportunity,
        second.candidate.run.opportunity,
      ],
    },
    { ...request, runIds: [candidate.run.id, second.candidate.run.id] },
    at,
  );
  assert.equal(multi.decisions[0]?.verdict.status, "ready");
  assert.equal(multi.decisions[1]?.verdict.status, "blocked");
  const handoff = publicLesson(
    candidate.run.id,
    at,
    candidate.objective,
    multi.decisions,
  );
  assert.equal(handoff.status, "partial");
  assert.equal(handoff.sessionRuns.length, 2);
});

test("one whole-unit swap increases completed essentials without exceeding budget or losing a completed facet", () => {
  const { candidate, input, request } = lessonFixture();
  const prepared = prepareLesson([candidate], input, request, at);
  const r = prepared.runs[0];
  assert.ok(r);
  const first = r.candidates.find((c) => c.unit.afterUnitIds.length === 0);
  const second = r.candidates.find((c) => c.unit.afterUnitIds.length > 0);
  assert.ok(first && second);
  // Tiny bounded oracle fixture, evaluated by the pure selector only.
  // The combined unit is worth more complete facets, but costs five minutes;
  // the individual definition has better first-step gain/minute.
  const pair = {
    ...first,
    unit: {
      ...first.unit,
      id: "combined",
      minutes: 5,
      facetIds: [...first.unit.facetIds, ...second.unit.facetIds],
      atomIds: [...first.unit.atomIds, ...second.unit.atomIds],
      links: [...first.unit.links, ...second.unit.links],
      fits: [...first.unit.fits, ...second.unit.fits],
      afterUnitIds: [],
      check: {
        ...first.unit.check,
        criterionIds: [
          ...first.unit.check.criterionIds,
          ...second.unit.check.criterionIds,
        ],
        answerClaimIds: [
          ...first.unit.check.answerClaimIds,
          ...second.unit.check.answerClaimIds,
        ],
      },
    },
    items: [...first.items, ...second.items],
    key: "combined",
  };
  const expensive = { ...second, unit: { ...second.unit, minutes: 4 } };
  const choices = [first, expensive, pair];
  const fixture = { ...r, candidates: choices };
  const chosen = chooseUnits([fixture], 5);
  const count = (units: typeof choices) =>
    new Set(units.flatMap((c) => c.unit.facetIds)).size;
  let oracle = 0;
  for (let mask = 0; mask < 1 << choices.length; mask++) {
    const proposal = choices.filter((_, i) => Boolean(mask & (1 << i)));
    if (validSelection(proposal, [fixture], 5))
      oracle = Math.max(oracle, count(proposal));
  }
  assert.equal(count(chosen), oracle);
  assert.deepEqual(
    chosen.map((c) => c.unit.id),
    ["combined"],
  );
});
