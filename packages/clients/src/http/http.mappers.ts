import type { validateJsonRequest } from "./http.validators.ts";

export function toFetchOptions(
  request: ReturnType<typeof validateJsonRequest>,
  signal: AbortSignal,
): RequestInit {
  return {
    method: request.method,
    headers: {
      ...(request.body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
      ...request.headers,
    },
    ...(request.body === undefined
      ? {}
      : { body: JSON.stringify(request.body) }),
    signal,
    redirect: "error",
  };
}
