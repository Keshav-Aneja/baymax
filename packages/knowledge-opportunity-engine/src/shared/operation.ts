import { Clock, Effect } from "effect";
import { operationError } from "./errors.ts";
export function attempt<A>(operation: string, work: () => A | Promise<A>) {
  return Effect.tryPromise({
    try: async () => work(),
    catch: operationError,
  }).pipe(Effect.withSpan(operation));
}
export const now = Effect.map(Clock.currentTimeMillis, (ms) =>
  new Date(ms).toISOString(),
);
