import { Effect, Clock } from "effect";
import { researchError } from "./errors.ts";
export function attempt<A>(name: string, work: () => Promise<A>) {
  return Effect.tryPromise({ try: work, catch: researchError }).pipe(
    Effect.withSpan(name),
  );
}
export const now = Effect.map(Clock.currentTimeMillis, (ms) =>
  new Date(ms).toISOString(),
);
