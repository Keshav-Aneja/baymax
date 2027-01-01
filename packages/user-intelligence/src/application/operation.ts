import { Clock, Effect } from "effect";
import { operationError } from "../errors.ts";
export function attempt<A>(operation: string, work: () => A) {
  return Effect.try({
    try: work,
    catch: (cause) => operationError(operation, cause),
  }).pipe(Effect.withSpan(operation));
}

export const withTime = <A>(operation: string, work: (at: string) => A) =>
  Clock.currentTimeMillis.pipe(
    Effect.flatMap((ms) =>
      attempt(operation, () => work(new Date(ms).toISOString())),
    ),
  );
