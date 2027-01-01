import { Effect, Either } from "effect";
import type { LearningSessionError } from "@baymax/learning-session-engine/errors";
import type {
  Materials,
  Sessions,
} from "@baymax/learning-session-engine/services";
import type { AppRuntime } from "../../../bootstrap/runtime.ts";
export const learningStatus: Record<LearningSessionError["kind"], number> = {
  InvalidInput: 400,
  NotFound: 404,
  Conflict: 409,
  StorageFailure: 500,
};
export async function runLearning<A>(
  runtime: AppRuntime,
  operation: Effect.Effect<A, LearningSessionError, Materials | Sessions>,
): Promise<A> {
  const result = await runtime.runPromise(Effect.either(operation));
  if (Either.isLeft(result)) throw result.left;
  return result.right;
}
