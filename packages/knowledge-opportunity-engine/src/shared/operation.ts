import { Clock, Effect } from "effect";
import { operationError } from "./errors.ts";
export function attempt<A>(operation: string, work: () => A) {
  return Effect.try({ try: work, catch: operationError }).pipe(
    Effect.withSpan(operation),
  );
}
export const now = Effect.map(Clock.currentTimeMillis, (ms) =>
  new Date(ms).toISOString(),
);
