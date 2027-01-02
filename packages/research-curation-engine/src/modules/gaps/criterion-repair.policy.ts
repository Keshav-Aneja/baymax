import type {
  Criterion,
  ObjectiveFacet,
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  CriterionAction,
  EvidenceBundle,
  InvestigatedVersion,
  ResearchGap,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { criterionSupport } from "../evidence/criterion-support.policy.ts";
import { evidenceId } from "../evidence/passages.policy.ts";
import { versionKey } from "../research/document-allocation.policy.ts";
import { gapPriority } from "./gap.policy.ts";

export const repairVersion = "criterion-repair-v1";
const keyFor = (
  run: ResearchRun,
  plan: ObjectivePlan,
  criterionId: string,
  strategy: CriterionAction["strategy"],
) =>
  evidenceId("criterion-gap", [
    run.id,
    plan.planVersion,
    criterionId,
    strategy,
  ]);
const promised = (plan: ObjectivePlan) =>
  plan.facets
    .filter((f) => plan.sessionFacetIds.includes(f.id))
    .flatMap((f) => f.criteria.map((c) => ({ facet: f, criterion: c })));
const learned = (facet: ObjectiveFacet, context: LearnerContext) =>
  facet.confirmedPrerequisiteConceptIds.every((id) =>
    context.effective.knowledge.some(
      (k) => k.conceptId === id && k.level === "mastered",
    ),
  );

/** Retain all prior claims and passages for opposition checking. Unresolved
 * attempts contribute adverse evidence, never teaching atoms. */
export function criterionEvidence(
  primary: EvidenceBundle,
  gaps: readonly ResearchGap[],
): EvidenceBundle[] {
  return [
    primary,
    ...gaps.flatMap((g) =>
      g.followup
        ? [g.status === "resolved" ? g.followup : { ...g.followup, atoms: [] }]
        : [],
    ),
  ];
}
function makeGap(
  run: ResearchRun,
  plan: ObjectivePlan,
  facet: ObjectiveFacet,
  criterion: Criterion,
  group: SearchGroup | undefined,
  strategy: CriterionAction["strategy"],
  context: LearnerContext,
  at: string,
): ResearchGap {
  const query =
    group && (strategy === "alternate" ? group.alternate : group.primary);
  const prepared = learned(facet, context);
  return {
    id: keyFor(run, plan, criterion.id, strategy),
    userId: run.userId,
    runId: run.id,
    type:
      facet.role === "mechanism"
        ? "mechanism"
        : facet.role === "limitation"
          ? "applicability"
          : "evidence",
    question: criterion.requirement,
    query: query ?? criterion.subject,
    ...(group ? { questionId: group.id } : {}),
    claimIds: [],
    importance: facet.priority === "essential" ? 1 : 0.5,
    estimatedInformationGain: 0.5,
    estimatedCost: 1,
    priority: 0.5,
    // This is a shadow education gap, not a replacement for an existing blocker.
    blocking: false,
    retrievable: Boolean(query) && prepared,
    status: prepared ? "open" : "deferred",
    documentLimit: 0,
    updatedAt: at,
    ...(!prepared
      ? { resolution: "Confirmed learner prerequisite is not demonstrated" }
      : {}),
  };
}
export function initialCriterionGaps(
  run: ResearchRun,
  plan: ObjectivePlan,
  groups: readonly SearchGroup[],
  primary: EvidenceBundle,
  context: LearnerContext,
  at: string,
) {
  return promised(plan).flatMap(({ facet, criterion }) => {
    const before = criterionSupport(criterion, [primary], undefined);
    if (before.state === "supported") return [];
    const group = groups.find((g) => g.criterionIds.includes(criterion.id));
    return [
      makeGap(run, plan, facet, criterion, group, "primary", context, at),
    ];
  });
}
export function consecutiveZeroGain(actions: readonly CriterionAction[]) {
  let streak = 0;
  for (const action of [...actions].sort((a, b) => a.ordinal - b.ordinal)) {
    if (action.status === "settled") streak = action.gain ? 0 : streak + 1;
  }
  return streak;
}
export function criterionFor(plan: ObjectivePlan, id: string) {
  return promised(plan).find((x) => x.criterion.id === id);
}
export function isCriterionGap(
  run: ResearchRun,
  plan: ObjectivePlan,
  id: string,
) {
  return promised(plan).some(
    ({ criterion }) =>
      keyFor(run, plan, criterion.id, "primary") === id ||
      keyFor(run, plan, criterion.id, "alternate") === id ||
      keyFor(run, plan, criterion.id, "observation") === id,
  );
}
export function repairChoice(input: {
  run: ResearchRun;
  plan: ObjectivePlan;
  groups: readonly SearchGroup[];
  primary: EvidenceBundle;
  gaps: readonly ResearchGap[];
  actions: readonly CriterionAction[];
  visited: readonly InvestigatedVersion[];
  context: LearnerContext;
  minimumPriority: number;
  documentLimit: number;
  at: string;
}) {
  const {
    run,
    plan,
    groups,
    primary,
    gaps,
    actions,
    visited,
    context,
    minimumPriority,
    documentLimit,
    at,
  } = input;
  const bundles = criterionEvidence(primary, gaps);
  if (consecutiveZeroGain(actions) >= 2)
    return {
      kind: "stop" as const,
      detail: "two-consecutive-zero-gain-actions",
    };
  const visitedKeys = new Set(visited.map(versionKey));
  const unused = run.opportunity.candidates.some(
    (c) => !visitedKeys.has(versionKey(c)),
  );
  const proposals = promised(plan).flatMap(({ facet, criterion }, index) => {
    const before = criterionSupport(criterion, bundles, undefined);
    if (
      before.state === "supported" ||
      before.state === "conflicted" ||
      (before.state === "missing" && before.reason === "conflict") ||
      !learned(facet, context)
    )
      return [];
    const group = groups.find((g) => g.criterionIds.includes(criterion.id));
    if (!group) return [];
    const prior = actions.filter((a) => a.criterionId === criterion.id);
    const strategy =
      unused && !prior.some((a) => a.strategy === "primary")
        ? "primary"
        : group.alternate && !prior.some((a) => a.strategy === "alternate")
          ? "alternate"
          : undefined;
    if (!strategy) return [];
    const gap = makeGap(
      run,
      plan,
      facet,
      criterion,
      group,
      strategy,
      context,
      at,
    );
    const saved = gaps.find((g) => g.id === gap.id);
    if ((saved && saved.status !== "open") || (!saved && gaps.length >= 40))
      return [];
    const importance = gap.importance;
    const fit = plan.learnerDepth === "unknown" ? 0.5 : 1;
    const gain = (strategy === "primary" ? 0.8 : 0.5) * fit;
    const priority = gapPriority(importance, gain, Math.max(1, documentLimit));
    if (priority < minimumPriority) return [];
    const action: CriterionAction = {
      gapId: gap.id,
      ordinal: Math.max(0, ...actions.map((a) => a.ordinal)) + 1,
      groupId: group.id,
      planVersion: plan.planVersion,
      criterionId: criterion.id,
      actionKey: evidenceId("criterion-action", [
        run.userId,
        run.id,
        plan.planVersion,
        criterion.id,
        gap.query.normalize("NFKC").toLowerCase().trim(),
        run.opportunity.candidates.map(versionKey).sort(),
        strategy,
        repairVersion,
      ]),
      strategy,
      query: gap.query,
      visitedVersions: [...visited].sort((a, b) =>
        versionKey(a).localeCompare(versionKey(b)),
      ),
      before: before.state,
      chargedUnits: 0,
      gain: 0,
      status: "reserved",
    };
    return [
      {
        index,
        action,
        gap: {
          ...gap,
          estimatedInformationGain: gain,
          estimatedCost: Math.max(1, documentLimit),
          priority,
        },
      },
    ];
  });
  proposals.sort(
    (a, b) =>
      b.gap.priority - a.gap.priority ||
      a.index - b.index ||
      a.action.criterionId.localeCompare(b.action.criterionId),
  );
  const next = proposals[0];
  if (next) return { kind: "action" as const, ...next };
  return {
    kind: "stop" as const,
    detail: promised(plan).every(
      ({ criterion }) =>
        criterionSupport(criterion, bundles, undefined).state === "supported",
    )
      ? "promised-criteria-supported"
      : "no-high-value-criterion-action",
  };
}
export function settleCriterion(
  action: CriterionAction,
  criterion: Criterion,
  primary: EvidenceBundle,
  gaps: readonly ResearchGap[],
  followup: EvidenceBundle,
  gap: ResearchGap,
  at: string,
  chargedUnits: number,
  retrievalFailed: boolean,
) {
  const before = criterionSupport(
    criterion,
    criterionEvidence(primary, gaps),
    undefined,
  );
  const after = criterionSupport(
    criterion,
    [...criterionEvidence(primary, gaps), followup],
    undefined,
  );
  const gained =
    !retrievalFailed &&
    before.state !== "supported" &&
    after.state === "supported";
  const resolved: ResearchGap = {
    ...gap,
    followup,
    updatedAt: at,
    status: gained ? "resolved" : "unresolvable",
    resolution: gained
      ? "The exact promised criterion gained admissible support"
      : retrievalFailed
        ? "Retrieval failed; criterion remains open"
        : "No new support for the required criterion",
  };
  const settled: CriterionAction = {
    ...action,
    status: "settled",
    after: retrievalFailed ? before.state : after.state,
    chargedUnits,
    gain: gained ? 1 : 0,
    stopDetail: gained
      ? "criterion-supported"
      : before.state === "supported"
        ? "criterion-already-supported"
        : retrievalFailed
          ? "retrieval-failed"
          : "zero-criterion-gain",
  };
  return { gap: resolved, action: settled };
}
