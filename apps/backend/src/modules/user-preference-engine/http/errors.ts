import { Effect, Either } from "effect";
import {
  DomainError,
  type DomainErrorKind,
  type IntelligenceError,
} from "@baymax/user-preference-engine/errors";
import type { Services } from "@baymax/user-preference-engine/services";
import type { AppRuntime } from "../../../bootstrap/runtime.ts";

export const statusByKind: Record<DomainErrorKind, number> = {
  InvalidInput: 400,
  Unauthorized: 401,
  Forbidden: 403,
  NotFound: 404,
  Conflict: 409,
  InterpretationFailed: 422,
};
export function run<A>(
  runtime: AppRuntime,
  effect: Effect.Effect<A, IntelligenceError, Services>,
): Promise<A> {
  return runtime.runPromise(Effect.either(effect)).then((result) => {
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
}
export function required<A>(value: A | undefined, message: string): A {
  if (value === undefined) throw new DomainError({ kind: "NotFound", message });
  return value;
}
