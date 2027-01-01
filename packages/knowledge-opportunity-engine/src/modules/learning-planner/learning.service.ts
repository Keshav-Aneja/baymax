import { Context, Effect, Layer } from "effect";
import type {
  LearningPlanRequest,
  PrerequisiteInput,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { planLearning } from "./learning.policy.ts";
import { validatePrerequisite } from "./learning-graph.policy.ts";

const makeLearningPlanner = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  return {
    generate: (userId: string, input: LearningPlanRequest) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("learning.generate", () =>
          store.transaction(async (store) =>
            store.saveLearningPlan(
              planLearning(
                context,
                input,
                await store.prerequisites(userId),
                at,
              ),
            ),
          ),
        );
      }),
    plans: (userId: string) =>
      attempt("learning.plans", () => store.learningPlans(userId)),
    confirmPrerequisite: (userId: string, input: PrerequisiteInput) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("learning.prerequisite", () =>
          store.transaction(async (store) => {
            const edges = await store.prerequisites(userId);
            if (
              edges.length >= 200 ||
              !validatePrerequisite(context, edges, input)
            )
              throw new OpportunityError({
                kind: "InvalidInput",
                message:
                  "Prerequisites must be visible, permitted concepts and form an acyclic graph",
              });
            const existing = edges.find(
              (e) =>
                e.targetConceptId === input.targetConceptId &&
                e.prerequisiteConceptId === input.prerequisiteConceptId,
            );
            if (existing) return existing;
            const edge = { ...input, userId, confirmedAt: at };
            await store.savePrerequisite(edge);
            return edge;
          }),
        );
      }),
    prerequisites: (userId: string) =>
      attempt("learning.prerequisites", () => store.prerequisites(userId)),
  };
});
export class LearningPlanner extends Context.Tag("@baymax/LearningPlanner")<
  LearningPlanner,
  Effect.Effect.Success<typeof makeLearningPlanner>
>() {
  static readonly layer = Layer.effect(this, makeLearningPlanner);
}
