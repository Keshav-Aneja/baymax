import { Data } from "effect";
export class LearningSessionError extends Data.TaggedError(
  "LearningSessionError",
)<{
  kind: "InvalidInput" | "NotFound" | "Conflict" | "StorageFailure";
  message: string;
  cause?: unknown;
}> {}
export const invalid = (message: string) =>
  new LearningSessionError({ kind: "InvalidInput", message });
export const missing = (message: string) =>
  new LearningSessionError({ kind: "NotFound", message });
export const conflict = (message: string) =>
  new LearningSessionError({ kind: "Conflict", message });
