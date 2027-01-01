import { Data } from "effect";

export class HttpClientError extends Data.TaggedError("HttpClientError")<{
  readonly kind:
    "invalid-request" | "transport" | "http-status" | "invalid-json";
  readonly status?: number;
}> {}
