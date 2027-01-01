import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  RunDecision,
  type CriterionLink,
  type CurationDecision,
  type CurationRequest,
  type CuratedAtom,
  type EvidenceBundle,
  type GapReason,
  type LessonAction,
  type LessonGap,
  type LessonVerdict,
  type ReviewedTeachingMaterial,
  type KnowledgePackage,
} from "@baymax/contracts/research-curation";
import type { ResearchInput } from "../ranking/ranking.policy.ts";
import { assessClaim } from "../evidence/assessment.policy.ts";
import { normalizeAssertion } from "../evidence/passages.policy.ts";
import {
  collectEligibleAtoms,
  materializePackage,
  type CurationInput,
} from "./curation.policy.ts";
import {
  allocateUnitMinutes,
  reviewedUnit,
  type ReviewedUnit,
  type UnitResult,
} from "./reviewed-unit.policy.ts";
import { lessonCoverage } from "./lesson-coverage.policy.ts";

export const lessonPolicyVersion = "reviewed-lesson-v1";
export type LessonRunInput = CurationInput & {
  objective: ObjectivePlan | undefined;
  materials: readonly ReviewedTeachingMaterial[];
};
type Request = CurationRequest & { mode: KnowledgePackage["mode"] };
export type PreparedRun = {
  input: LessonRunInput;
  bundles: EvidenceBundle[];
  candidates: ReviewedUnit[];
  rejections: Extract<UnitResult, { kind: "rejected" }>[];
  eligible: CuratedAtom[];
  researchLinks: CriterionLink[];
};
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const unique = <T>(a: readonly T[]) => [...new Set(a)];
const itemKey = (runId: string, id: string) => runId + ":" + id;
const atomKey = (item: CuratedAtom) => item.runId + ":" + item.atom.id;
function facetKeys(units: readonly ReviewedUnit[]) {
  return new Set(
    units.flatMap((c) =>
      c.unit.facetIds.map((id) => itemKey(c.unit.runId, id)),
    ),
  );
}
function criterionKeys(units: readonly ReviewedUnit[]) {
  return new Set(
    units.flatMap((c) =>
      c.unit.links.map((l) => itemKey(c.unit.runId, l.criterionId)),
    ),
  );
}
function wordsKey(item: CuratedAtom) {
  return normalizeAssertion(item.atom.canonicalExplanation);
}

export function prepareLesson(
  runs: LessonRunInput[],
  input: ResearchInput,
  request: Request,
  at: string,
): { runs: PreparedRun[]; decisions: CurationDecision[] } {
  const collected = collectEligibleAtoms(runs, input, request, at, true);
  const everyPassage = runs.flatMap((r) =>
    r.bundles.flatMap((b) => b.passages),
  );
  const eligible = collected.queues.flat().filter((item) => {
    const conflict = item.claims.some(
      (c) =>
        assessClaim(
          c,
          { statement: c.statement, kind: c.kind, references: [] },
          everyPassage,
          at,
        ).assessment.status !== "supported",
    );
    if (conflict)
      collected.decisions.push({
        runId: item.runId,
        atomId: item.atom.id,
        outcome: "deferred",
        reason: "Cross-run competing evidence",
      });
    return !conflict;
  });
  return {
    runs: runs.map((r) => {
      const local = eligible.filter((i) => i.runId === r.run.id);
      const bundles = [
        ...r.bundles,
        ...runs
          .filter((x) => x.run.id !== r.run.id)
          .flatMap((x) => x.bundles.map((b) => ({ ...b, atoms: [] }))),
      ];
      const objective = r.objective;
      const materialResults = objective
        ? r.materials.map((m) =>
            reviewedUnit(
              m,
              objective,
              local,
              bundles,
              input.context,
              at,
              r.materials,
            ),
          )
        : [];
      return {
        input: r,
        bundles,
        eligible: local,
        researchLinks: materialResults.flatMap((m) =>
          m.kind === "eligible"
            ? m.candidate.unit.links
            : (m.reviewedLinks ?? []),
        ),
        candidates: materialResults.flatMap((m) =>
          m.kind === "eligible" ? [m.candidate] : [],
        ),
        rejections: materialResults.flatMap((m) =>
          m.kind === "rejected" ? [m] : [],
        ),
      };
    }),
    decisions: collected.decisions,
  };
}
export function validSelection(
  units: readonly ReviewedUnit[],
  runs: readonly PreparedRun[],
  budget: number,
) {
  const ids = new Set(units.map((c) => c.unit.id));
  if (
    ids.size !== units.length ||
    units.some((c) => c.unit.afterUnitIds.some((id) => !ids.has(id))) ||
    new Set(units.flatMap((c) => c.items.map(atomKey))).size !==
      units.flatMap((c) => c.items).length ||
    units.reduce((s, c) => s + c.unit.minutes, 0) > budget
  )
    return false;
  for (const r of runs) {
    const group = units.filter((u) => u.unit.runId === r.input.run.id);
    if (
      group.length > 20 ||
      group.reduce((s, u) => s + u.unit.minutes, 0) >
        (r.input.objective?.minutes ?? 0)
    )
      return false;
  }
  const checked = new Set<string>();
  while (checked.size < units.length) {
    const available = units.filter(
      (u) =>
        !checked.has(u.unit.id) &&
        u.unit.afterUnitIds.every((id) => checked.has(id)),
    );
    if (!available.length) return false;
    for (const c of available) checked.add(c.unit.id);
  }
  return true;
}
function gain(
  candidate: ReviewedUnit,
  selected: readonly ReviewedUnit[],
  run: PreparedRun,
  all: readonly ReviewedUnit[],
) {
  const criteria = criterionKeys(selected),
    facets = facetKeys(selected);
  const newCriteria = unique(
    candidate.unit.links.map((l) =>
      itemKey(candidate.unit.runId, l.criterionId),
    ),
  ).filter((id) => !criteria.has(id)).length;
  const newFacets = candidate.unit.facetIds.filter(
    (id) => !facets.has(itemKey(candidate.unit.runId, id)),
  ).length;
  const bridge =
    all.some((c) => c.unit.afterUnitIds.includes(candidate.unit.id)) ||
    run.input.objective?.mode === "revision";
  const evidenceFacet = run.input.objective?.facets.some(
    (f) => candidate.unit.facetIds.includes(f.id) && f.role === "evidence",
  );
  const sources = new Set(
    selected.flatMap((u) =>
      u.items.flatMap((i) => i.passages.map((p) => p.independenceGroupId)),
    ),
  );
  const diverse =
    evidenceFacet &&
    newCriteria > 0 &&
    candidate.items.some((i) =>
      i.passages.some((p) => !sources.has(p.independenceGroupId)),
    );
  const seen = new Set(selected.flatMap((u) => u.items.map(wordsKey)));
  const redundant = candidate.items.filter((i) => seen.has(wordsKey(i))).length;
  return {
    value:
      (4 * newCriteria +
        2 * newFacets +
        Number(bridge) +
        0.5 * Number(diverse) -
        redundant) /
      candidate.unit.minutes,
    newFacets,
  };
}
export function orderReviewedUnits(
  units: readonly ReviewedUnit[],
  runs: readonly PreparedRun[],
) {
  const roleOrder = {
    definition: 0,
    mechanism: 1,
    comparison: 2,
    example: 3,
    evidence: 4,
    limitation: 5,
    application: 6,
  };
  const role = (c: ReviewedUnit) => {
    const p = runs.find((r) => r.input.run.id === c.unit.runId)?.input
      .objective;
    return Math.min(
      6,
      ...(p?.facets
        .filter((f) => c.unit.facetIds.includes(f.id))
        .map((f) => roleOrder[f.role]) ?? []),
    );
  };
  const out: ReviewedUnit[] = [];
  const completed = new Set<string>();
  while (out.length < units.length) {
    const next = units
      .filter(
        (u) =>
          !completed.has(u.unit.id) &&
          u.unit.afterUnitIds.every((id) => completed.has(id)),
      )
      .sort((a, b) => role(a) - role(b) || compare(a.key, b.key))[0];
    if (!next) throw Error("Invalid reviewed unit dependency order");
    out.push(next);
    completed.add(next.unit.id);
  }
  return out;
}
export function chooseUnits(runs: readonly PreparedRun[], budget: number) {
  const all = runs.flatMap((r) => r.candidates);
  const order = [...runs].sort(
    (a, b) =>
      b.input.synthesis.postRanking.overallScore -
        a.input.synthesis.postRanking.overallScore ||
      compare(a.input.brief.objective, b.input.brief.objective),
  );
  let selected: ReviewedUnit[] = [];
  let advanced = true;
  while (advanced) {
    advanced = false;
    for (const run of order) {
      const candidates = run.candidates
        .filter(
          (c) =>
            !selected.some((s) => s.unit.id === c.unit.id) &&
            validSelection([...selected, c], runs, budget),
        )
        .map((c) => ({ c, ...gain(c, selected, run, all) }))
        .filter((c) => c.value > 0)
        .sort(
          (a, b) =>
            b.value - a.value ||
            b.newFacets - a.newFacets ||
            b.c.fitScore - a.c.fitScore ||
            a.c.unit.minutes - b.c.unit.minutes ||
            compare(a.c.key, b.c.key),
        );
      const next = candidates[0];
      if (next) {
        selected.push(next.c);
        advanced = true;
      }
    }
  }
  // One deterministic swap, only if it preserves every previously completed
  // essential and strictly increases completed required outcomes.
  const old = facetKeys(selected);
  let best: ReviewedUnit[] | undefined;
  const essentials = new Set(
    runs.flatMap(
      (r) =>
        r.input.objective?.facets
          .filter(
            (f) =>
              f.priority === "essential" &&
              r.input.objective?.sessionFacetIds.includes(f.id),
          )
          .map((f) => itemKey(r.input.run.id, f.id)) ?? [],
    ),
  );
  const essentialCount = (keys: ReadonlySet<string>) =>
    [...keys].filter((id) => essentials.has(id)).length;
  let bestCount = essentialCount(old);
  for (const candidate of all
    .filter((c) => !selected.some((s) => s.unit.id === c.unit.id))
    .sort((a, b) => compare(a.key, b.key))) {
    for (const remove of selected) {
      const proposal = [...selected.filter((s) => s !== remove), candidate];
      if (!validSelection(proposal, runs, budget)) continue;
      const next = facetKeys(proposal);
      if (
        essentialCount(next) > bestCount &&
        [...old].every((id) => next.has(id))
      ) {
        best = proposal;
        bestCount = essentialCount(next);
      }
    }
  }
  if (best) selected = best;
  return orderReviewedUnits(selected, runs);
}
const actionFor: Record<GapReason, LessonAction> = {
  "no-access": "seek-evidence",
  "no-match": "seek-evidence",
  "inadequate-support": "seek-evidence",
  conflict: "review-conflict",
  prerequisite: "learn-prerequisite",
  time: "schedule-next",
  level: "learn-prerequisite",
  "no-run": "replan",
  unparsed: "clarify",
  unassessed: "clarify",
  "no-check": "replan",
};
export function decisionForRun(
  prepared: PreparedRun,
  selected: readonly ReviewedUnit[],
): RunDecision {
  const { input, bundles } = prepared,
    plan = input.objective;
  if (!plan)
    return RunDecision.parse({
      runId: input.run.id,
      planVersion: "unassessed",
      policyVersion: lessonPolicyVersion,
      research: { planVersion: "unassessed", stage: "research", facets: [] },
      delivery: { planVersion: "unassessed", stage: "delivery", facets: [] },
      units: [],
      verdict: {
        status: "blocked",
        reason: "unassessed",
        nextAction: "clarify",
        gaps: [],
      },
    });
  const own = selected.filter((c) => c.unit.runId === input.run.id);
  const units = own.map((c) => c.unit);
  const reviewed = prepared.researchLinks;
  const research = lessonCoverage(plan, bundles, undefined, reviewed);
  const delivery = lessonCoverage(
    plan,
    bundles,
    own.flatMap((c) => c.items),
    units.flatMap((u) => u.links),
  );
  const gaps: LessonGap[] = plan.sessionFacetIds.flatMap((id) => {
    const delivered = delivery.facets.find((f) => f.facetId === id);
    if (delivered?.state === "supported") return [];
    const found = research.facets.find((f) => f.facetId === id);
    const reason: GapReason =
      delivered?.state === "conflicted" || found?.state === "conflicted"
        ? "conflict"
        : input.report.gaps.some(
              (g) =>
                g.blocking &&
                g.type === "prerequisite" &&
                g.status !== "resolved",
            )
          ? "prerequisite"
          : input.report.gaps.some(
                (g) =>
                  g.blocking &&
                  g.type === "contradiction" &&
                  g.status !== "resolved",
              )
            ? "conflict"
            : prepared.candidates.some((c) => c.unit.facetIds.includes(id))
              ? "time"
              : (prepared.rejections.find((r) => r.facetIds.includes(id))
                  ?.reason ??
                (found?.state === "supported"
                  ? "no-check"
                  : "inadequate-support"));
    return [
      {
        facetId: id,
        criterionIds:
          delivered?.results
            .filter((r) => r.result.state !== "supported")
            .map((r) => r.criterionId) ?? [],
        reason,
        nextAction: actionFor[reason],
      },
    ];
  });
  const complete =
    plan.planningState === "assessable" &&
    plan.sessionFacetIds.length > 0 &&
    units.length > 0 &&
    !gaps.length;
  let verdict: LessonVerdict;
  if (complete)
    verdict = {
      status: "ready",
      unitIds: units.map((u) => u.id),
      coveredFacetIds: plan.sessionFacetIds,
    };
  else if (units.length && gaps.length)
    verdict = {
      status: "partial",
      unitIds: units.map((u) => u.id),
      narrowerOutcome: units[0]?.outcome ?? "Reviewed scoped outcome",
      gaps,
    };
  else {
    const reason =
      plan.planningState !== "assessable"
        ? "unparsed"
        : (gaps[0]?.reason ?? "no-check");
    verdict = {
      status: "blocked",
      reason,
      nextAction: actionFor[reason],
      gaps,
    };
  }
  return RunDecision.parse({
    runId: input.run.id,
    planVersion: plan.planVersion,
    policyVersion: lessonPolicyVersion,
    research,
    delivery,
    units,
    verdict,
  });
}
export function selectLesson(
  id: string,
  runs: LessonRunInput[],
  input: ResearchInput,
  request: Request,
  at: string,
) {
  const prepared = prepareLesson(runs, input, request, at);
  const budget = Math.min(
    request.maxMinutes,
    input.context.effective.learningBudgetMinutes ?? request.maxMinutes,
  );
  const selected = chooseUnits(prepared.runs, budget);
  const sequence = selected.flatMap(allocateUnitMinutes);
  const selectedIds = new Set(sequence.map(atomKey));
  const decisions = prepared.decisions.concat(
    prepared.runs.flatMap((r) =>
      r.eligible.map((item) => ({
        runId: item.runId,
        atomId: item.atom.id,
        outcome: selectedIds.has(atomKey(item))
          ? ("selected" as const)
          : ("deferred" as const),
        reason: selectedIds.has(atomKey(item))
          ? "Selected complete reviewed group"
          : "No reviewed complete unit selected in scope and budget",
      })),
    ),
  );
  return {
    package: materializePackage(
      id,
      runs,
      input,
      request,
      at,
      sequence,
      decisions,
    ),
    decisions: prepared.runs.map((r) => decisionForRun(r, selected)),
  };
}
