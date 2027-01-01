import { Data } from "effect";
export class ResearchError extends Data.TaggedError("ResearchError")<{
  readonly kind: "InvalidInput" | "NotFound" | "Conflict" | "StorageFailure";
  readonly message: string;
  readonly cause?: unknown;
}> {}
export function researchError(cause: unknown): ResearchError {
  if (cause instanceof ResearchError) return cause;
  return new ResearchError({
    kind: "StorageFailure",
    message: "Research operation failed",
    cause,
  });
}
