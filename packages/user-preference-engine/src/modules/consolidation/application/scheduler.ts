import { Clock, Effect, Schedule } from "effect";
import { Events } from "../../../composition/services.ts";

export function scheduledConsolidation(userId: string, at?: Date) {
  return Effect.gen(function* () {
    const events = yield* Events;
    const now = at ?? new Date(yield* Clock.currentTimeMillis);
    const day = now.toISOString().slice(0, 10);
    return yield* events.record(userId, "system", {
      id: "consolidation-" + day,
      occurredAt: day + "T00:00:00.000Z",
      type: "profile.consolidate",
      mode: "scheduled",
    });
  });
}
export function consolidationSchedule(userId: string, intervalMinutes: number) {
  if (intervalMinutes === 0) return Effect.void;
  return scheduledConsolidation(userId).pipe(
    Effect.catchAll((error) =>
      Effect.logError("Consolidation check failed", error._tag),
    ),
    Effect.repeat(Schedule.spaced(intervalMinutes * 60_000)),
    Effect.asVoid,
  );
}
