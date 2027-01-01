import { Effect } from "effect";
import {
  ReviewedTeachingMaterial,
  type ResearchRun,
} from "@baymax/contracts/research-curation";
import type { ResearchRepository } from "../../ports/repository.ts";
import { TeachingMaterials } from "../../ports/teaching-materials.ts";
import { attempt } from "../../shared/operation.ts";
import { conflict, missing } from "../research/investigation-state.service.ts";

/** Connection-independent load of the exact persisted research/review context.
 * No external/model call is part of this read adapter. */
export async function loadResearchArtifacts(
  store: ResearchRepository,
  userId: string,
  runId: string,
) {
  const run = await store.findRun(userId, runId);
  if (!run) throw missing();
  const [brief, synthesis, report, evidence, batch] = await Promise.all([
    store.brief(userId, runId),
    store.synthesis(userId, runId),
    store.gapReport(userId, runId),
    store.evidenceBundle(userId, runId),
    store.findBatch(userId, run.rankingBatchId),
  ]);
  if (!brief || !synthesis || !report || !evidence || !batch)
    throw conflict("Research artifacts incomplete");
  return {
    run,
    brief,
    synthesis,
    report,
    bundles: [
      evidence,
      ...report.gaps.flatMap((g) =>
        g.followup
          ? [
              g.status === "resolved"
                ? g.followup
                : { ...g.followup, atoms: [] },
            ]
          : [],
      ),
    ],
    mode: batch.batch.request.mode,
    policyVersion: batch.batch.policyVersion,
  };
}
export function approvedMaterials(
  userId: string,
  run: ResearchRun,
  planVersion: string,
  provider: typeof TeachingMaterials.Service,
) {
  return provider.read(userId, run.id, planVersion).pipe(
    Effect.flatMap((raw) =>
      attempt("lessons.materials.validate", async () => {
        const materials = ReviewedTeachingMaterial.array().max(100).parse(raw);
        if (
          new Set(materials.map((m) => m.id)).size !== materials.length ||
          materials.some(
            (m) =>
              m.ownerId !== userId ||
              m.runId !== run.id ||
              m.planVersion !== planVersion,
          )
        )
          throw conflict(
            "Approved material outside requested owner/run/revision",
          );
        return materials;
      }),
    ),
  );
}
