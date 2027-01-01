import { Context, Effect, Layer } from "effect";
import { ResearchStore } from "../../ports/repository.ts";
import { ResearchError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { canTransition } from "./run.policy.ts";

const makeRuns = Effect.gen(function* () {
  const repository = yield* ResearchStore;
  return {
    list: (userId: string) =>
      attempt("research.runs", () => repository.runs(userId)),
    cancel: (userId: string, id: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("research.cancel", () =>
          repository.transaction(async (store) => {
            const run = await store.findRun(userId, id);
            if (!run)
              throw new ResearchError({
                kind: "NotFound",
                message: "Research run not found",
              });
            if (run.status === "cancelled") return run;
            if (!canTransition(run.status, "cancelled"))
              throw new ResearchError({
                kind: "Conflict",
                message: "Run cannot be cancelled",
              });
            const next = {
              ...run,
              status: "cancelled" as const,
              updatedAt: at,
            };
            if (!(await store.updateRun(next, run.status)))
              throw new ResearchError({
                kind: "Conflict",
                message: "Run changed",
              });
            return next;
          }),
        );
      }),
  };
});
export class ResearchRuns extends Context.Tag("@baymax/ResearchRuns")<
  ResearchRuns,
  Effect.Effect.Success<typeof makeRuns>
>() {
  static readonly layer = Layer.effect(this, makeRuns);
}
