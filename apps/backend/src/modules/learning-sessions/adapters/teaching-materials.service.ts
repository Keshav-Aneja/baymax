import { Effect, Layer } from "effect";
import { TeachingMaterials } from "@baymax/research-curation-engine/teaching-materials";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { Materials } from "@baymax/learning-session-engine/services";
import { bindReviewedMaterials } from "./material-binding.mappers.ts";

export const reviewedTeachingMaterialsLayer = Layer.effect(
  TeachingMaterials,
  Effect.gen(function* () {
    const materials = yield* Materials,
      store = yield* ResearchStore;
    return {
      read: (ownerId, runId, planVersion) =>
        Effect.gen(function* () {
          const artifacts = yield* Effect.tryPromise({
            try: async () => {
              const plan = await store.runObjective(ownerId, runId);
              const primary = await store.evidenceBundle(ownerId, runId);
              const gaps = await store.gapReport(ownerId, runId);
              return {
                plan,
                bundles: [
                  ...(primary ? [primary] : []),
                  ...(gaps?.gaps.flatMap((g) =>
                    g.followup
                      ? [
                          g.status === "resolved"
                            ? g.followup
                            : { ...g.followup, atoms: [] },
                        ]
                      : [],
                  ) ?? []),
                ],
              };
            },
            catch: (cause) =>
              new ResearchError({
                kind: "StorageFailure",
                message: "Could not resolve reviewed material source bindings",
                cause,
              }),
          });
          if (!artifacts.plan || artifacts.plan.planVersion !== planVersion)
            return [];
          const views = yield* materials
            .approvedForPlan(ownerId, planVersion)
            .pipe(
              Effect.mapError(
                (cause) =>
                  new ResearchError({
                    kind: "StorageFailure",
                    message: "Approved material unavailable",
                    cause,
                  }),
              ),
            );
          return bindReviewedMaterials(
            ownerId,
            runId,
            artifacts.plan,
            artifacts.bundles,
            views,
          ).map((b) => b.material);
        }),
    };
  }),
);
