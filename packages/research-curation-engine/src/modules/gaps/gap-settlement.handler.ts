import type { Criterion } from "@baymax/contracts/knowledge-opportunities";
import type {
  CriterionAction,
  EvidenceBundle,
  ResearchGap,
  RetrievedDocument,
} from "@baymax/contracts/research-curation";
import type { ResearchRepository } from "../../ports/repository.ts";
import { conflict } from "../research/investigation-state.service.ts";
import { retrievedVersion } from "../research/document-allocation.policy.ts";
import { guardGapRun } from "./gap-state.service.ts";
import { settleCriterion } from "./criterion-repair.policy.ts";
import { resolveGap } from "./gap.policy.ts";

export async function checkpointGap(
  store: ResearchRepository,
  input: {
    userId: string;
    runId: string;
    leaseId: string;
    finishedAt: string;
    uniqueSlots: boolean;
    docs: RetrievedDocument[];
    gap: ResearchGap;
    action: CriterionAction | undefined;
    criterion: Criterion | undefined;
    evidence: EvidenceBundle;
    gaps: ResearchGap[];
    bundle: EvidenceBundle;
    retrievalFailed: boolean;
    criterionAware: boolean;
  },
) {
  const {
    userId,
    runId,
    leaseId,
    finishedAt,
    uniqueSlots,
    docs,
    gap,
    action,
    criterion,
    evidence,
    gaps,
    bundle,
    retrievalFailed,
    criterionAware,
  } = input;
  const resolved = resolveGap(gap, evidence, bundle, finishedAt, docs);

  const active = await guardGapRun(store, userId, runId, leaseId, finishedAt);
  let charged = docs.length;
  if (uniqueSlots) {
    charged = 0;
    for (const doc of docs)
      if (
        await store.recordInvestigatedVersion(
          userId,
          runId,
          retrievedVersion(doc),
        )
      )
        charged++;
  }
  if (action && criterion) {
    const settled = settleCriterion(
      action,
      criterion,
      evidence,
      gaps,
      bundle,
      gap,
      finishedAt,
      charged,
      retrievalFailed,
    );
    await store.saveGap(settled.gap);
    await store.saveCriterionAction(userId, runId, settled.action);
  } else {
    const guardedResult =
      criterionAware && gap.claimIds.length === 0
        ? {
            ...resolved,
            status: "unresolvable" as const,
            resolution:
              "No criterion or exact claim was bound; unrelated evidence cannot close this gap",
          }
        : resolved;
    await store.saveGap(
      retrievalFailed
        ? {
            ...guardedResult,
            status: "unresolvable",
            resolution: "Follow-up retrieval failed; uncertainty retained",
          }
        : guardedResult,
    );
  }
  const next = {
    ...active,
    usage: {
      ...active.usage,
      maxDocuments: Math.max(
        0,
        active.usage.maxDocuments - gap.documentLimit + charged,
      ),
    },
    updatedAt: finishedAt,
  };
  if (!(await store.updateRun(next, active.status)))
    throw conflict("Run changed");
}
