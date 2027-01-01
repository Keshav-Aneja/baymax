import { Context, Effect, Layer, Option } from "effect";
import type {
  LearningPlanRequest,
  PrerequisiteInput,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { KnowledgeLearningTreatment } from "../../ports/learning-treatment.ts";
import { buildObjectivePlan } from "./objective.policy.ts";
import { objectiveKey } from "./objective-identity.policy.ts";
import { planLearning } from "./learning.policy.ts";
import { validatePrerequisite } from "./learning-graph.policy.ts";

const makeLearningPlanner = Effect.gen(function* () {
  const treatment = Option.getOrElse(
    yield* Effect.serviceOption(KnowledgeLearningTreatment),
    () => "legacy" as const,
  );
  const candidate = learningFeatures(treatment).objectivePlans;
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  return {
    generate: (userId: string, input: LearningPlanRequest) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("learning.generate", () =>
          store.transaction(async (store) => {
            const planned = planLearning(
              context,
              input,
              await store.prerequisites(userId),
              at,
              candidate,
              learningFeatures(treatment).targeted,
            );
            if (!candidate) return store.saveLearningPlan(planned);
            const snapshots = planned.intents.map((intent) =>
              buildObjectivePlan(
                context,
                intent,
                learningFeatures(treatment).openCausalScope,
              ),
            );
            const value = {
              ...planned,
              intents: snapshots.map((item) => item.intent),
            };
            const id = objectiveKey("plan", [
              value.userId,
              value.profileVersion,
              value.budgetMinutes,
              value.intents,
              value.deferred,
            ]);
            const saved = await store.saveLearningPlan({ ...value, id });
            for (const item of snapshots)
              await store.saveObjectivePlan(userId, saved.id, item.plan);
            return saved;
          }),
        );
      }),
    objectiveForIntent: (userId: string, planId: string, intentId: string) =>
      attempt("learning.objective-for-intent", async () => {
        const plan = (await store.learningPlans(userId)).find(
          (p) => p.id === planId,
        );
        if (!plan?.intents.some((i) => i.id === intentId))
          throw new OpportunityError({
            kind: "NotFound",
            message: "Learning intent not found",
          });
        const objective = (await store.objectivePlans(userId, [intentId])).find(
          (p) =>
            p.intentId === intentId && p.profileVersion === plan.profileVersion,
        );
        if (!objective)
          throw new OpportunityError({
            kind: "NotFound",
            message: "Objective snapshot not found",
          });
        return objective;
      }),
    objectivePlans: (userId: string, intentIds: readonly string[]) =>
      attempt("learning.objective-plans", () =>
        store.objectivePlans(userId, intentIds),
      ),
    objectivePlanByVersion: (userId: string, planVersion: string) =>
      attempt("learning.objective-by-version", () =>
        store.objectivePlanByVersion(userId, planVersion),
      ),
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
