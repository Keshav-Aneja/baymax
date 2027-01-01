import { Data } from "effect";

export type DomainErrorKind =
  | "InvalidInput"
  | "Unauthorized"
  | "Forbidden"
  | "NotFound"
  | "Conflict"
  | "InterpretationFailed";

export class DomainError extends Data.TaggedError("DomainError")<{
  readonly kind: DomainErrorKind;
  readonly message: string;
}> {}

export class PersistenceError extends Data.TaggedError("PersistenceError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

export type IntelligenceError = DomainError | PersistenceError;
export function operationError(
  operation: string,
  cause: unknown,
): IntelligenceError {
  return cause instanceof DomainError
    ? cause
    : new PersistenceError({ operation, cause });
}
