import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import {
  RoutingPlan,
  RoutingStepResult,
  type RoutingPlanInput,
  type ExecutionApproval,
  type RoutingStep,
  type RoutedRun,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { RoutingExecutor } from "../../ports/tool-intelligence.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { buildStrategy } from "./strategy.policy.ts";
import {
  initialRun,
  reserveBatch,
  settleStep,
  summarise,
  telemetry,
} from "./run.policy.ts";

const notFound = () =>
  new OpportunityError({
    kind: "NotFound",
    message: "Research routing record not found",
  });
const unknownResult: RoutingStepResult = {
  status: "uncertain",
  executionIds: [],
  documentIds: [],
  calls: 0,
  newVersions: 0,
  eligibleEvidenceIds: [],
  reason: "Dispatch outcome could not be confirmed; not retried",
};
const makeRouting = Effect.gen(function* () {
  const store = yield* KnowledgeStore,
    executor = yield* RoutingExecutor;
  const getPlan = (owner: string, id: string) =>
    attempt("routing.plan", async () => {
      const plan = await store.routingPlan(owner, id);
      if (!plan) throw notFound();
      return plan;
    });
  const getRun = (owner: string, id: string) =>
    attempt("routing.run", async () => {
      const run = await store.routingRun(owner, id);
      if (!run) throw notFound();
      return run;
    });
  function checkApproval(plan: RoutingPlan, approval: ExecutionApproval) {
    return approval.consent === true && approval.planVersion === plan.version
      ? Effect.void
      : Effect.fail(
          new OpportunityError({
            kind: "InvalidInput",
            message: "Explicit approval for this plan version required",
          }),
        );
  }
  function mutate(
    owner: string,
    id: string,
    transform: (run: RoutedRun, at: string) => RoutedRun,
  ) {
    return Effect.flatMap(now, (at) =>
      attempt("routing.update", () =>
        store.transaction(async (tx) => {
          const run = await tx.routingRun(owner, id);
          if (!run) throw notFound();
          const updated = transform(run, at);
          await tx.updateRoutingRun(updated);
          return updated;
        }),
      ),
    );
  }
  function workStep(owner: string, id: string, step: RoutingStep) {
    return Effect.gen(function* () {
      const outcome = yield* Effect.either(
        executor.execute(owner, step).pipe(
          Effect.flatMap((value) =>
            Effect.try({
              try: () => RoutingStepResult.parse(value),
              catch: () =>
                new OpportunityError({
                  kind: "StorageFailure",
                  message: "Invalid routing result",
                }),
            }),
          ),
        ),
      );
      yield* mutate(owner, id, (run, at) =>
        settleStep(
          run,
          step,
          outcome._tag === "Right" ? outcome.right : unknownResult,
          at,
        ),
      );
    }).pipe(
      Effect.onInterrupt(() =>
        mutate(owner, id, (run, at) =>
          settleStep(run, step, unknownResult, at),
        ).pipe(Effect.ignore),
      ),
    );
  }
  function advance(owner: string, id: string, plan: RoutingPlan) {
    return Effect.gen(function* () {
      for (let round = 0; round <= plan.steps.length + 1; round++) {
        const at = yield* now;
        const claimed = yield* attempt("routing.claim", () =>
          store.transaction(async (tx) => {
            const run = await tx.routingRun(owner, id);
            if (!run) throw notFound();
            const batch = reserveBatch(run, plan, at);
            await tx.updateRoutingRun(batch.run);
            return batch;
          }),
        );
        if (claimed.claimed.length) {
          yield* Effect.forEach(
            claimed.claimed,
            (step) => workStep(owner, id, step),
            { concurrency: 2, discard: true },
          );
          continue;
        }
        if (claimed.claimLocal) {
          yield* Effect.gen(function* () {
            const outcome = yield* Effect.either(
              executor.research(owner, plan),
            );
            yield* mutate(owner, id, (run, at) =>
              run.localResearch.status !== "reserved"
                ? run
                : summarise(
                    {
                      ...run,
                      localResearch:
                        outcome._tag === "Right"
                          ? {
                              ...run.localResearch,
                              status: outcome.right.status,
                              result: outcome.right,
                            }
                          : { ...run.localResearch, status: "uncertain" },
                    },
                    at,
                  ),
            );
          }).pipe(
            Effect.onInterrupt(() =>
              mutate(owner, id, (run, at) =>
                run.localResearch.status !== "reserved"
                  ? run
                  : summarise(
                      {
                        ...run,
                        localResearch: {
                          ...run.localResearch,
                          status: "uncertain",
                        },
                      },
                      at,
                    ),
              ).pipe(Effect.ignore),
            ),
          );
          continue;
        }
        return claimed.run;
      }
      return yield* getRun(owner, id);
    });
  }
  return {
    capabilities: () => executor.capabilities(),
    plan: (owner: string, input: RoutingPlanInput) =>
      Effect.gen(function* () {
        const createdAt = yield* now,
          capabilities = yield* executor.capabilities();
        const plan = RoutingPlan.parse({
          id: randomUUID(),
          userId: owner,
          version: 1,
          createdAt,
          input,
          ...buildStrategy(
            input,
            capabilities,
            telemetry(
              yield* attempt("routing.tool-memory", () =>
                store.routingHistory(owner, 100),
              ),
            ),
          ),
        });
        yield* attempt("routing.save-plan", () => store.saveRoutingPlan(plan));
        return plan;
      }),
    getPlan,
    getRun,
    execute: (owner: string, id: string, approval: ExecutionApproval) =>
      Effect.gen(function* () {
        const plan = yield* getPlan(owner, id);
        yield* checkApproval(plan, approval);
        const at = yield* now;
        const run = yield* attempt("routing.start", () =>
          store.transaction((tx) =>
            tx.storeRoutingRun(initialRun(plan, randomUUID(), at)),
          ),
        );
        return yield* advance(owner, run.id, plan);
      }),
    resume: (owner: string, id: string, approval: ExecutionApproval) =>
      Effect.gen(function* () {
        const run = yield* getRun(owner, id),
          plan = yield* getPlan(owner, run.planId);
        yield* checkApproval(plan, approval);
        return yield* advance(owner, id, plan);
      }),
    telemetry: (owner: string) =>
      Effect.map(
        attempt("routing.history", () => store.routingHistory(owner, 100)),
        telemetry,
      ),
  };
});
export class RoutingResearch extends Context.Tag("@baymax/RoutingResearch")<
  RoutingResearch,
  Effect.Effect.Success<typeof makeRouting>
>() {
  static readonly layer = Layer.effect(this, makeRouting);
}
