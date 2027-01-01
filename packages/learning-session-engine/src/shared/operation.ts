import { Clock, Effect } from "effect";
import { LearningSessionError } from "./errors.ts";
export const now = Effect.map(Clock.currentTimeMillis, (ms) =>
  new Date(ms).toISOString(),
);
export function attempt<A>(stage: string, work: () => Promise<A>) {
  return Effect.tryPromise({
    try: work,
    catch: (cause) =>
      cause instanceof LearningSessionError
        ? cause
        : new LearningSessionError({
            kind: "StorageFailure",
            message: "Learning session operation failed: " + stage,
            cause,
          }),
  });
}
