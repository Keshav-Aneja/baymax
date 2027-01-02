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

async function boundedJson(
  response: Response,
  maxBytes: number,
): Promise<unknown> {
  if (!response.body) throw new Error("Missing response body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error("Response limit exceeded");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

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
              const result: unknown =
                request.maxResponseBytes === undefined
                  ? await response.json()
                  : await boundedJson(response, request.maxResponseBytes);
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
  PublicDocumentHttpClient,
  publicDocumentHttpLayer,
  type PublicDocumentResponse,
  type PublicDocumentHttpService,
  publicHttpLayer,
  type PublicHttpService,
  type PublicResponse,
} from "./public-http.service.ts";
export {
  type PublicRequest,
  isPublicAddress,
} from "./public-http.validators.ts";
export {
  PinnedGithubTextClient,
  pinnedGithubTextLayer,
} from "./pinned-github-text.service.ts";
