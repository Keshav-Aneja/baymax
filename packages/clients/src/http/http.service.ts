import { Context, Effect, Layer } from "effect";
import { HttpClientError } from "./http.errors.ts";
import { type JsonRequest, validateJsonRequest } from "./http.validators.ts";
import { toFetchOptions } from "./http.mappers.ts";

export { HttpClientError };
export type { JsonRequest };
export interface HttpClientService {
  readonly requestJson: (
    request: JsonRequest,
  ) => Effect.Effect<unknown, HttpClientError>;
}
export class HttpClient extends Context.Tag("@baymax/clients/HttpClient")<
  HttpClient,
  HttpClientService
>() {}

/** The sole server-side network boundary. Never retry a request implicitly. */
export function httpClientLayer(transport: typeof fetch = fetch) {
  const service: HttpClientService = {
    requestJson: (input) =>
      Effect.gen(function* () {
        const request = yield* Effect.try({
          try: () => validateJsonRequest(input),
          catch: () => new HttpClientError({ kind: "invalid-request" }),
        });
        return yield* Effect.tryPromise({
          try: async (signal) => {
            const response = await transport(
              request.url,
              toFetchOptions(
                request,
                AbortSignal.any([
                  signal,
                  AbortSignal.timeout(request.timeoutMs),
                ]),
              ),
            );
            if (!response.ok) {
              // Do not read or expose error bodies: they may contain request data.
              await response.body?.cancel().catch(() => undefined);
              throw new HttpClientError({
                kind: "http-status",
                status: response.status,
              });
            }
            try {
              const result: unknown = await response.json();
              return result;
            } catch {
              throw new HttpClientError({ kind: "invalid-json" });
            }
          },
          catch: (cause) =>
            cause instanceof HttpClientError
              ? cause
              : new HttpClientError({ kind: "transport" }),
        });
      }).pipe(Effect.withSpan("external-http.request")),
  };
  return Layer.succeed(HttpClient, service);
}

export {
  PublicHttpClient,
  publicHttpLayer,
  type PublicHttpService,
  type PublicResponse,
} from "./public-http.service.ts";
export {
  type PublicRequest,
  isPublicAddress,
} from "./public-http.validators.ts";
