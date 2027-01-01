import { Effect, Schedule } from "effect";
import { Orchestration } from "./orchestration.service.ts";
import type { DiscoveryRunRequest } from "@baymax/contracts/knowledge-opportunities";
export function discoverySchedule(
  userId: string,
  intervalMinutes: number,
  request: DiscoveryRunRequest,
) {
  if (intervalMinutes === 0) return Effect.void;
  const task = Effect.flatMap(Orchestration, (service) =>
    service.run(userId, request),
  ).pipe(
    Effect.catchAll((error) =>
      Effect.logWarning("Discovery cycle failed", error.kind),
    ),
  );
  return task.pipe(
    Effect.repeat(Schedule.spaced(intervalMinutes * 60_000)),
    Effect.asVoid,
  );
}
