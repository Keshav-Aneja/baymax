import { Effect, Schedule } from "effect";
import { ResearchCycleRequest } from "@baymax/contracts/research-curation";
import { ResearchOrchestration } from "./orchestration.service.ts";
import { now } from "../../shared/operation.ts";
export function researchSchedule(
  userId: string,
  interval: number,
  mode: "continuous" | "personalized",
) {
  if (interval === 0) return Effect.void;
  const task = Effect.gen(function* () {
    const service = yield* ResearchOrchestration,
      at = yield* now;
    const existing = (yield* service.cycles(userId)).find(
      (cycle) => cycle.request.mode === mode && cycle.retryable,
    );
    const bucket = Math.floor(Date.parse(at) / (interval * 60000));
    yield* service.run(
      userId,
      existing?.request ??
        ResearchCycleRequest.parse({ id: mode + "-" + bucket, mode }),
    );
  }).pipe(
    Effect.catchAll((error) =>
      Effect.logWarning("Research cycle failed", error.kind, error.message),
    ),
  );
  return task.pipe(
    Effect.repeat(Schedule.spaced(interval + " minutes")),
    Effect.asVoid,
  );
}
