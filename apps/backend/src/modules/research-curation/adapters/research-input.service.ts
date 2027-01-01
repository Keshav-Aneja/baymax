import { Effect, Layer } from "effect";
import { Profiles } from "@baymax/user-preference-engine/services";
import {
  LearningPlanner,
  OpportunityBank,
  SourceIntelligence,
} from "@baymax/knowledge-opportunity-engine/services";
import { ResearchInputs } from "@baymax/research-curation-engine/inputs";
import { ResearchError } from "@baymax/research-curation-engine/errors";

export const researchInputLayer = Layer.effect(
  ResearchInputs,
  Effect.gen(function* () {
    const profiles = yield* Profiles;
    const opportunities = yield* OpportunityBank;
    const learning = yield* LearningPlanner;
    const sourceIntelligence = yield* SourceIntelligence;
    return {
      read: (userId: string) =>
        Effect.gen(function* () {
          const context = yield* profiles.context(userId);
          const all = yield* opportunities.list(userId);
          const qualified = yield* opportunities.qualified(userId);
          const prerequisites = yield* learning.prerequisites(userId);
          const evaluations = yield* sourceIntelligence.evaluations(userId);
          const latest = yield* profiles.context(userId);
          if (latest.profile.version !== context.profile.version)
            return yield* Effect.fail(
              new ResearchError({
                kind: "Conflict",
                message: "Learner context changed during ranking",
              }),
            );
          return {
            context,
            opportunities: [
              ...new Map(
                [...all, ...qualified].map((item) => [item.id, item]),
              ).values(),
            ],
            eligibleIds: qualified.map((item) => item.id),
            prerequisites,
            evaluations,
          };
        }).pipe(
          Effect.mapError((cause) =>
            cause instanceof ResearchError
              ? cause
              : new ResearchError({
                  kind: "StorageFailure",
                  message: "Could not read research inputs",
                  cause,
                }),
          ),
        ),
    };
  }),
);
