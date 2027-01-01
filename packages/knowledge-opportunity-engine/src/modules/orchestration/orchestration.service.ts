import { randomUUID } from "node:crypto";
import { Context, Effect, Layer, Option } from "effect";
import type {
  DiscoveryRun,
  DiscoveryRunRequest,
  OpportunityFeedbackInput,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { emptyMetrics, evaluateDiscovery } from "./orchestration.policy.ts";
import { monitorSources } from "./monitoring.handler.ts";
import { learningFeatures } from "@baymax/contracts/learning-engine/treatment";
import { KnowledgeLearningTreatment } from "../../ports/learning-treatment.ts";
import { personalizedDiscovery } from "./personalized.handler.ts";

const makeOrchestration = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const treatment = Option.getOrElse(
    yield* Effect.serviceOption(KnowledgeLearningTreatment),
    () => "legacy" as const,
  );
  const { targeted } = learningFeatures(treatment);
  return {
    run: (userId: string, input: DiscoveryRunRequest) =>
      Effect.gen(function* () {
        const startedAt = yield* now;
        const run: DiscoveryRun = {
          id: randomUUID(),
          userId,
          mode: input.mode,
          request: input,
          status: "running",
          startedAt,
          metrics: emptyMetrics(),
          sourceRunIds: [],
          opportunityIds: [],
          qualifiedOpportunityIds: [],
          errors: [],
        };
        yield* attempt("discovery.claim", () =>
          store.transaction((store) => store.claimDiscoveryRun(run)),
        );
        let finished = false;
        const work = Effect.gen(function* () {
          const outcome =
            input.mode === "continuous"
              ? yield* Effect.either(monitorSources(userId, input, run))
              : yield* Effect.either(
                  personalizedDiscovery(userId, input, run, targeted),
                );
          const finishedAt = yield* now;
          if (outcome._tag === "Left")
            run.errors.push({
              stage: "orchestration",
              code: outcome.left.kind,
            });
          const result: DiscoveryRun = {
            ...run,
            finishedAt,
            status:
              outcome._tag === "Left"
                ? "failed"
                : run.errors.length
                  ? "partial"
                  : "succeeded",
          };
          yield* attempt("discovery.finish", () =>
            store.transaction((store) => store.finishDiscoveryRun(result)),
          );
          finished = true;
          return result;
        });
        return yield* work.pipe(
          Effect.ensuring(
            Effect.suspend(() =>
              finished
                ? Effect.void
                : Effect.flatMap(now, (finishedAt) =>
                    attempt("discovery.interrupted", () =>
                      store.transaction((store) =>
                        store.finishDiscoveryRun({
                          ...run,
                          status: "failed",
                          finishedAt,
                          errors: [
                            ...run.errors,
                            { stage: "orchestration", code: "interrupted" },
                          ],
                        }),
                      ),
                    ).pipe(Effect.ignore),
                  ),
            ),
          ),
        );
      }),
    runs: (userId: string) =>
      attempt("discovery.runs", () => store.discoveryRuns(userId)),
    feedback: (userId: string, input: OpportunityFeedbackInput) =>
      Effect.gen(function* () {
        const recordedAt = yield* now;
        return yield* attempt("discovery.feedback", () =>
          store.transaction(async (store) => {
            const item = await store.findOpportunity(
              userId,
              input.opportunityId,
            );
            if (!item)
              throw new OpportunityError({
                kind: "NotFound",
                message: "Opportunity not found",
              });
            if (item.status !== "selected" && item.status !== "consumed")
              throw new OpportunityError({
                kind: "InvalidInput",
                message: "Feedback requires selected or consumed opportunity",
              });
            const feedback = {
              ...input,
              userId,
              recordedAt,
              sourceIds: [
                ...new Set(item.candidates.flatMap((c) => c.sourceIds)),
              ],
            };
            await store.saveOpportunityFeedback(feedback);
            return feedback;
          }),
        );
      }),
    evaluation: (userId: string) =>
      attempt("discovery.evaluation", async () =>
        evaluateDiscovery(
          await store.opportunities(userId),
          await store.opportunityFeedback(userId),
        ),
      ),
  };
});
export class Orchestration extends Context.Tag(
  "@baymax/KnowledgeOrchestration",
)<Orchestration, Effect.Effect.Success<typeof makeOrchestration>>() {
  static readonly layer = Layer.effect(this, makeOrchestration);
}
