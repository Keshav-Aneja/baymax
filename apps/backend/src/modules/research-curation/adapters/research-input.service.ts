import { ResearchAdvisor } from "@baymax/research-curation-engine/research-advisor";
import { adviseGroups } from "./research-advisor-group.service.ts";
import { Effect, Layer, Option } from "effect";
import { Profiles } from "@baymax/user-preference-engine/services";
import {
  LearningPlanner,
  OpportunityBank,
  SourceIntelligence,
} from "@baymax/knowledge-opportunity-engine/services";
import { ResearchLearningTreatment } from "@baymax/research-curation-engine/learning-treatment";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { planSearchGroups } from "@baymax/knowledge-opportunity-engine/policies/query-plan";
import { ResearchInputs } from "@baymax/research-curation-engine/inputs";
import { ResearchError } from "@baymax/research-curation-engine/errors";

export const researchInputLayer = Layer.effect(
  ResearchInputs,
  Effect.gen(function* () {
    const treatment = Option.getOrElse(
      yield* Effect.serviceOption(ResearchLearningTreatment),
      () => "legacy" as const,
    );
    const profiles = yield* Profiles;
    const advisor = Option.getOrUndefined(
      yield* Effect.serviceOption(ResearchAdvisor),
    );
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
          const objectivePlans = learningFeatures(treatment).objectivePlans
            ? yield* learning.objectivePlans(
                userId,
                qualified.flatMap((item) =>
                  item.learningIntentId ? [item.learningIntentId] : [],
                ),
              )
            : [];
          const searchGroups = learningFeatures(treatment).targeted
            ? (yield* Effect.forEach(objectivePlans, (p) => {
                const baseline = planSearchGroups(p, context);
                return advisor
                  ? adviseGroups(
                      advisor,
                      p,
                      context,
                      baseline,
                      profiles.context(userId).pipe(
                        Effect.map(
                          (c) => c.profile.version === context.profile.version,
                        ),
                        Effect.orDie,
                      ),
                    )
                  : Effect.succeed(baseline);
              })).flat()
            : [];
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
            ...(learningFeatures(treatment).objectivePlans
              ? {
                  objectivePlans,
                  ...(learningFeatures(treatment).targeted
                    ? {
                        searchGroups,
                      }
                    : {}),
                }
              : {}),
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
