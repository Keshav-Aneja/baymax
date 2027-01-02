import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  CriterionAction,
  EvidenceBundle,
  InvestigatedVersion,
  ResearchGap,
  ResearchRun,
  GapResolutionRequest,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  ObservationRepairPreview,
  type ObservationRepairInput,
} from "@baymax/contracts/research-curation/observation-repair";
import {
  criterionSupport,
  matchesCriterion,
} from "../evidence/criterion-support.policy.ts";
import { evidenceId, normalizeAssertion } from "../evidence/passages.policy.ts";
import {
  criterionEvidence,
  criterionFor,
  repairChoice,
  consecutiveZeroGain,
} from "./criterion-repair.policy.ts";
import { gapPriority } from "./gap.policy.ts";
import { chooseObservationGuidedRepair } from "./observation-repair.policy.ts";
import { versionKey } from "../research/document-allocation.policy.ts";

type Baseline = Extract<ReturnType<typeof repairChoice>, { kind: "action" }>;
type LiveInput = {
  run: ResearchRun;
  plan: ObjectivePlan;
  groups: readonly SearchGroup[];
  primary: EvidenceBundle;
  gaps: readonly ResearchGap[];
  actions: readonly CriterionAction[];
  visited: readonly InvestigatedVersion[];
  context: LearnerContext;
  request: GapResolutionRequest;
  contextInspectionAvailable: boolean;
  deadline: string;
  at: string;
  baseline: Baseline;
};
const order = (a: CriterionAction, b: CriterionAction) => a.ordinal - b.ordinal;
const form = (value: string) =>
  normalizeAssertion(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const mentions = (statement: string, subject: string) =>
  (" " + form(statement) + " ").includes(" " + form(subject) + " ");

/** Derive all advisor inputs from the bound run, observed persisted local
 * results and existing allowances. Never pass external provider failures or
 * arbitrary caller data as local observations. */
export function liveObservationReplacement(input: LiveInput) {
  const {
    run,
    plan,
    groups,
    primary,
    gaps,
    actions,
    visited,
    context,
    request,
    deadline,
    at,
    baseline,
  } = input;
  const available = Math.min(
    request.maxFollowups - gaps.filter((gap) => gap.documentLimit > 0).length,
    run.budget.maxIterations - run.usage.maxIterations,
    run.budget.maxDocuments - run.usage.maxDocuments,
  );
  if (
    run.status !== "checking_gaps" ||
    plan.planningState !== "assessable" ||
    plan.profileVersion !== run.profileVersion ||
    context.profile.version !== run.profileVersion ||
    Date.parse(at) >= Date.parse(deadline) ||
    available <= 0 ||
    actions.some((action) => action.strategy === "observation") ||
    gaps.length >= 40 ||
    consecutiveZeroGain(actions) >= 2
  )
    return undefined;
  const bundles = criterionEvidence(primary, gaps);
  // Prefer the most recent observed zero-gain essential criterion, not an
  // invented gap or a failure unrelated to local retrieval.
  for (const prior of [...actions].sort((a, b) => order(b, a))) {
    if (
      prior.status !== "settled" ||
      prior.gain !== 0 ||
      prior.stopDetail !== "zero-criterion-gain" ||
      prior.planVersion !== plan.planVersion
    )
      continue;
    const promised = criterionFor(plan, prior.criterionId);
    const group = groups.find(
      (g) =>
        g.id === prior.groupId &&
        g.planVersion === plan.planVersion &&
        g.criterionIds.includes(prior.criterionId),
    );
    const previousGap = gaps.find((gap) => gap.id === prior.gapId);
    if (
      !promised ||
      !group ||
      !previousGap ||
      previousGap.userId !== run.userId ||
      previousGap.runId !== run.id ||
      previousGap.status !== "unresolvable" ||
      !previousGap.followup ||
      promised.facet.priority !== "essential" ||
      !promised.facet.confirmedPrerequisiteConceptIds.every((id) =>
        context.effective.knowledge.some(
          (k) => k.conceptId === id && k.level === "mastered",
        ),
      )
    )
      continue;
    const criterion = promised.criterion;
    const before = criterionSupport(criterion, bundles, undefined);
    const initial = criterionSupport(criterion, [primary], undefined);
    if (
      before.state === "supported" ||
      before.state === "conflicted" ||
      (before.state === "missing" && before.reason === "conflict") ||
      initial.state === "supported"
    )
      continue;
    const anchor = previousGap.followup.passages.find(
      (passage) =>
        passage.field === "description" &&
        !passage.quarantined &&
        passage.locator !== undefined &&
        mentions(passage.text, criterion.subject) &&
        !matchesCriterion(criterion, passage.text),
    );
    const observed: ObservationRepairInput["observations"] = [];
    for (const item of [...actions]
      .filter((item) => item.criterionId === criterion.id)
      .sort(order)) {
      const gap = gaps.find((candidate) => candidate.id === item.gapId);
      if (item.status !== "settled" || !gap) continue;
      observed.push({
        actionKey: item.actionKey,
        kind: "fixed-repair",
        result:
          item.gain === 1
            ? "supported"
            : item.stopDetail === "retrieval-failed"
              ? "failed"
              : item.actionKey === prior.actionKey && anchor
                ? "candidate-passage"
                : "no-gain",
        query: item.query,
        recordedAt: gap.updatedAt,
      });
    }
    // Only the latest settled local observation for this criterion may guide a replacement.
    if (observed.at(-1)?.actionKey !== prior.actionKey) continue;
    const decision = chooseObservationGuidedRepair({
      ownerId: run.userId,
      runId: run.id,
      runRevision: evidenceId("run-revision", [
        run.id,
        run.status,
        run.updatedAt,
        run.usage,
        actions.map((action) => action.actionKey),
      ]),
      objectiveRevision: plan.planVersion,
      criterionId: criterion.id,
      essential: true,
      state: before.state,
      gapKind: "evidence",
      recurringGap: true,
      observations: observed,
      contextCandidates:
        anchor && input.contextInspectionAvailable
          ? [
              {
                documentId: anchor.documentId,
                documentVersion: anchor.documentVersion,
                passageId: anchor.id,
                anchorStart: anchor.start,
                anchorEnd: anchor.end,
                // Bounded requested offsets. Current owner-authorized extraction must
                // establish provenance for every neighbor during execution.
                allowedStart: Math.max(0, anchor.start - 600),
                allowedEnd: anchor.end + 600,
              },
            ]
          : [],
      localQueryAlternatives: [
        group.primary,
        ...(group.alternate ? [group.alternate] : []),
      ],
      availableCapabilities: [
        "local-query",
        ...(input.contextInspectionAvailable
          ? ["inspect-context" as const]
          : []),
      ],
      remaining: {
        fixedRepairSteps: Math.max(0, available),
        localReads: Math.max(0, available),
        externalCalls: 0,
        modelTokens: 0,
        costMicros: 0,
        deadline,
      },
      adaptationUsed: false,
      now: at,
    });
    if (decision.kind !== "inspect-context" && decision.kind !== "local-query")
      continue;
    // Do not spend an experiment slot simply relabeling the same fixed action.
    if (
      decision.kind === "local-query" &&
      baseline.action.criterionId === criterion.id &&
      form(baseline.action.query) === form(decision.query)
    )
      continue;
    const priority = gapPriority(1, 0.5, 1);
    if (priority < request.minimumPriority) continue;
    const gapId = evidenceId("criterion-gap", [
      run.id,
      plan.planVersion,
      criterion.id,
      "observation",
    ]);
    if (gaps.some((gap) => gap.id === gapId)) continue;
    const query =
      decision.kind === "local-query" ? decision.query : group.primary;
    const gap: ResearchGap = {
      id: gapId,
      userId: run.userId,
      runId: run.id,
      type:
        promised.facet.role === "mechanism"
          ? "mechanism"
          : promised.facet.role === "limitation"
            ? "applicability"
            : "evidence",
      question: criterion.requirement,
      query,
      questionId: group.id,
      claimIds: [],
      importance: 1,
      estimatedInformationGain: 0.5,
      estimatedCost: 1,
      priority,
      blocking: false,
      retrievable: true,
      status: "open",
      documentLimit: 0,
      updatedAt: at,
    };
    const action: CriterionAction = {
      gapId,
      ordinal: Math.max(0, ...actions.map((item) => item.ordinal)) + 1,
      groupId: group.id,
      planVersion: plan.planVersion,
      criterionId: criterion.id,
      actionKey: decision.actionKey,
      strategy: "observation",
      observation: decision,
      query,
      visitedVersions: [...visited].sort((a, b) =>
        versionKey(a).localeCompare(versionKey(b)),
      ),
      before: before.state,
      chargedUnits: 0,
      gain: 0,
      status: "reserved",
    };
    return { gap, action, decision };
  }
  return undefined;
}

export const observationPreview = (
  runId: string,
  reason: string,
  replacement?: ReturnType<typeof liveObservationReplacement>,
) =>
  ObservationRepairPreview.parse({
    runId,
    mode: "dry-run",
    eligible: Boolean(replacement),
    reason,
    ...(replacement ? { decision: replacement.decision } : {}),
  });
