import { Data } from "effect";

export class OpportunityError extends Data.TaggedError("OpportunityError")<{
  readonly kind:
    | "InvalidInput"
    | "NotFound"
    | "Conflict"
    | "AcquisitionFailed"
    | "StorageFailure";
  readonly message: string;
  readonly cause?: unknown;
}> {}

export function operationError(cause: unknown): OpportunityError {
  if (cause instanceof OpportunityError) return cause;
  return new OpportunityError({
    kind: "StorageFailure",
    message: "Knowledge store operation failed",
    cause,
  });
}
