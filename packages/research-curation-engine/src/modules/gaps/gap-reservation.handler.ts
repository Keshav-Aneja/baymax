import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  CriterionAction,
  EvidenceBundle,
  GapResolutionRequest,
  ResearchGap,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { ResearchRepository } from "../../ports/repository.ts";
import { conflict } from "../research/investigation-state.service.ts";
import { guardGapRun } from "./gap-state.service.ts";
import { liveObservationReplacement } from "./live-observation-repair.policy.ts";
import {
  consecutiveZeroGain,
  isCriterionGap,
  repairChoice,
} from "./criterion-repair.policy.ts";

export async function reserveGap(
  store: ResearchRepository,
  input: {
    userId: string;
    runId: string;
    leaseId: string;
    checkedAt: string;
    request: GapResolutionRequest;
    uniqueSlots: boolean;
    repairPlan: ObjectivePlan | undefined;
    groups: readonly SearchGroup[];
    evidence: EvidenceBundle;
    context: LearnerContext;
    observationCandidate?: {
      deadline: string;
      contextInspectionAvailable: boolean;
    };
  },
) {
  const {
    userId,
    runId,
    leaseId,
    checkedAt,
    request,
    uniqueSlots,
    repairPlan,
    groups,
    evidence,
    context,
    observationCandidate,
  } = input;

  const current = await guardGapRun(store, userId, runId, leaseId, checkedAt);
  const gaps = await store.gaps(userId, runId);
  const actions = repairPlan ? await store.criterionActions(userId, runId) : [];
  const resumed = gaps.find((g) => g.status === "investigating");
  if (resumed)
    return {
      kind: "reserved" as const,
      gap: resumed,
      current,
      gaps,
      action: actions.find((a) => a.gapId === resumed.id),
    };
  const attempted = gaps.filter((g) => g.documentLimit > 0).length;
  if (repairPlan && attempted >= request.maxFollowups)
    return { kind: "cap" as const };
  const perRepair = repairPlan
    ? 1
    : uniqueSlots
      ? current.depth === "deep"
        ? attempted === 0
          ? 2
          : 1
        : 2
      : 3;
  const available = Math.min(
    perRepair,
    current.budget.maxDocuments - current.usage.maxDocuments,
  );
  if (
    available <= 0 ||
    current.usage.maxIterations >= current.budget.maxIterations
  )
    return { kind: "budget" as const };
  let next: ResearchGap | undefined;
  let action: CriterionAction | undefined;
  if (repairPlan) {
    if (consecutiveZeroGain(actions) >= 2)
      return {
        kind: "none" as const,
        detail: "two-consecutive-zero-gain-actions",
      };
    const safety = gaps.find(
      (g) =>
        g.blocking &&
        g.status === "open" &&
        g.retrievable &&
        g.claimIds.length > 0 &&
        g.priority >= request.minimumPriority &&
        !isCriterionGap(current, repairPlan, g.id),
    );
    if (safety) next = safety;
    else {
      const visited = await store.investigatedVersions(userId, runId);
      const choice = repairChoice({
        run: current,
        plan: repairPlan,
        groups,
        primary: evidence,
        gaps,
        actions,
        visited,
        context,
        minimumPriority: request.minimumPriority,
        documentLimit: available,
        at: checkedAt,
      });
      if (choice.kind === "action") {
        const replacement =
          observationCandidate && uniqueSlots
            ? liveObservationReplacement({
                run: current,
                plan: repairPlan,
                groups,
                primary: evidence,
                gaps,
                actions,
                visited,
                context,
                request,
                contextInspectionAvailable:
                  observationCandidate.contextInspectionAvailable,
                deadline: observationCandidate.deadline,
                at: checkedAt,
                baseline: choice,
              })
            : undefined;
        next = replacement?.gap ?? choice.gap;
        action = replacement?.action ?? choice.action;
      } else
        return {
          kind: "none" as const,
          detail: choice.detail,
        };
    }
  } else
    next = gaps.find(
      (g) =>
        g.status === "open" &&
        g.retrievable &&
        g.priority >= request.minimumPriority,
    );
  if (!next) return { kind: "none" as const };
  const limit = Math.min(
    perRepair,
    current.budget.maxDocuments - current.usage.maxDocuments,
  );
  if (limit <= 0 || current.usage.maxIterations >= current.budget.maxIterations)
    return { kind: "budget" as const };
  const reserved: ResearchGap = {
    ...next,
    status: "investigating",
    documentLimit: limit,
    updatedAt: checkedAt,
  };
  await store.saveGap(reserved);
  if (action) await store.saveCriterionAction(userId, runId, action);
  const updated: ResearchRun = {
    ...current,
    usage: {
      ...current.usage,
      maxDocuments: current.usage.maxDocuments + limit,
      maxIterations: current.usage.maxIterations + 1,
    },
    updatedAt: checkedAt,
  };
  if (!(await store.updateRun(updated, current.status)))
    throw conflict("Run changed");
  return {
    kind: "reserved" as const,
    gap: reserved,
    current: updated,
    gaps,
    action,
  };
}
