import { Context, Effect, Layer } from "effect";
import { HttpClientError } from "./http.errors.ts";
import { PinnedGithubTextRequest } from "./pinned-github-text.validators.ts";

interface PinnedGithubTextService {
  readonly read: (
    request: PinnedGithubTextRequest,
  ) => Effect.Effect<Uint8Array, HttpClientError>;
}
export class PinnedGithubTextClient extends Context.Tag(
  "@baymax/clients/PinnedGithubTextClient",
)<PinnedGithubTextClient, PinnedGithubTextService>() {}

/** Separate fixed-host, anonymous, bounded text transport. No URL supplied
 * by remote content or the caller, redirects, cookies or arbitrary headers. */
export function pinnedGithubTextLayer(transport: typeof fetch = fetch) {
  return Layer.succeed(PinnedGithubTextClient, {
    read: (input) =>
      Effect.gen(function* () {
        const request = yield* Effect.try({
          try: () => PinnedGithubTextRequest.parse(input),
          catch: () => new HttpClientError({ kind: "invalid-request" }),
        });
        const path = [
          ...request.repository.split("/"),
          request.commitSha,
          ...request.path.split("/"),
        ]
          .map(encodeURIComponent)
          .join("/");
        const url = new URL("https://raw.githubusercontent.com/" + path);
        return yield* Effect.tryPromise({
          try: async (signal) => {
            const response = await transport(url, {
              method: "GET",
              headers: {
                Accept: "text/plain",
                "User-Agent": "Baymax owner-authorized source fragments",
              },
              credentials: "omit",
              redirect: "error",
              signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
            });
            if (response.status !== 200) {
              await response.body?.cancel().catch(() => undefined);
              throw new HttpClientError({
                kind: "http-status",
                status: response.status,
              });
            }
            const type = response.headers
              .get("content-type")
              ?.split(";")[0]
              ?.trim()
              .toLowerCase();
            if (type !== "text/plain" && type !== "text/markdown") {
              await response.body?.cancel().catch(() => undefined);
              throw new HttpClientError({ kind: "invalid-request" });
            }
            if (!response.body)
              throw new HttpClientError({ kind: "transport" });
            const reader = response.body.getReader();
            const chunks: Uint8Array[] = [];
            let length = 0;
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                length += value.byteLength;
                if (length > 120_000) {
                  await reader.cancel();
                  throw new HttpClientError({ kind: "invalid-request" });
                }
                chunks.push(value);
              }
              if (!length)
                throw new HttpClientError({ kind: "invalid-request" });
              return Buffer.concat(chunks);
            } finally {
              reader.releaseLock();
            }
          },
          catch: (cause) =>
            cause instanceof HttpClientError
              ? cause
              : new HttpClientError({ kind: "transport" }),
        });
      }).pipe(Effect.withSpan("external-http.pinned-github-text")),
  });
}
