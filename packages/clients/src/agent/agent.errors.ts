import { Data } from "effect";

export class AgentClientError extends Data.TaggedError("AgentClientError")<{
  readonly kind: "invalid-configuration" | "provider-error" | "invalid-output";
  readonly status?: number;
}> {}
