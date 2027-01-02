import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { Context, Effect, Layer } from "effect";
import { HttpClientError } from "./http.errors.ts";
import {
  isPublicAddress,
  validatePublicRequest,
  type PublicRequest,
} from "./public-http.validators.ts";

export type PublicResponse = {
  readonly status: 200 | 304;
  readonly body: string;
  readonly etag?: string;
};
export interface PublicHttpService {
  readonly get: (
    input: PublicRequest,
  ) => Effect.Effect<PublicResponse, HttpClientError>;
}
export class PublicHttpClient extends Context.Tag(
  "@baymax/clients/PublicHttpClient",
)<PublicHttpClient, PublicHttpService>() {}
export type PublicDocumentResponse = {
  readonly status: 200 | 304;
  readonly bytes: Uint8Array;
  readonly mediaType: string;
  readonly etag?: string;
};
export interface PublicDocumentHttpService {
  readonly get: (
    input: PublicRequest,
  ) => Effect.Effect<PublicDocumentResponse, HttpClientError>;
}
export class PublicDocumentHttpClient extends Context.Tag(
  "@baymax/clients/PublicDocumentHttpClient",
)<PublicDocumentHttpClient, PublicDocumentHttpService>() {}
type Target = { address: string; family: 4 | 6 };

/** Resolve *all* answers before opening a connection; the selected address is pinned to prevent DNS rebinding. */
async function resolvePublic(hostname: string): Promise<Target> {
  const host = hostname.replace(/^\[|\]$/g, "");
  const results = await lookup(host, { all: true });
  if (
    !results.length ||
    results.some((result) => !isPublicAddress(result.address))
  )
    throw new HttpClientError({ kind: "invalid-request" });
  const first = results[0];
  if (!first || (first.family !== 4 && first.family !== 6))
    throw new HttpClientError({ kind: "invalid-request" });
  return { address: first.address, family: first.family };
}

async function boundedGet(
  input: ReturnType<typeof validatePublicRequest>,
  signal: AbortSignal,
): Promise<PublicDocumentResponse> {
  const target = await resolvePublic(input.url.hostname);
  if (signal.aborted) throw new HttpClientError({ kind: "transport" });
  return new Promise((resolve, reject) => {
    const req = request(
      input.url,
      {
        method: "GET",
        headers: {
          Accept: input.accept,
          "Accept-Encoding": "identity",
          "User-Agent": "Baymax/0.1 knowledge acquisition",
          ...(input.etag ? { "If-None-Match": input.etag } : {}),
        },
        signal,
        family: target.family,
        lookup: (_hostname, _options, callback) =>
          callback(null, target.address, target.family),
      },
      (res) => {
        const status = res.statusCode;
        const etag =
          typeof res.headers.etag === "string" ? res.headers.etag : undefined;
        if (status === 304) {
          res.resume();
          resolve({
            status: 304,
            bytes: new Uint8Array(),
            mediaType: "",
            ...(etag ? { etag } : {}),
          });
          return;
        }
        if (status !== 200) {
          res.destroy();
          reject(
            new HttpClientError({
              kind: "http-status",
              ...(status === undefined ? {} : { status }),
            }),
          );
          return;
        }
        if (
          res.headers["content-encoding"] &&
          res.headers["content-encoding"] !== "identity"
        ) {
          res.destroy();
          reject(new HttpClientError({ kind: "invalid-request" }));
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > input.maxBytes) {
            res.destroy(new Error("Response size limit exceeded"));
            return;
          }
          chunks.push(chunk);
        });
        res.once("end", () =>
          resolve({
            status: 200,
            bytes: Buffer.concat(chunks),
            mediaType:
              (typeof res.headers["content-type"] === "string"
                ? res.headers["content-type"]
                : ""
              )
                .split(";")[0]
                ?.trim()
                .toLowerCase() ?? "",
            ...(etag ? { etag } : {}),
          }),
        );
        res.once("error", () =>
          reject(new HttpClientError({ kind: "transport" })),
        );
      },
    );
    req.once("error", () => reject(new HttpClientError({ kind: "transport" })));
    req.end();
  });
}
export function publicDocumentHttpLayer() {
  return Layer.succeed(PublicDocumentHttpClient, {
    get: (input) =>
      Effect.gen(function* () {
        const data = yield* Effect.try({
          try: () => validatePublicRequest(input),
          catch: () => new HttpClientError({ kind: "invalid-request" }),
        });
        return yield* Effect.tryPromise({
          try: (signal) =>
            boundedGet(
              data,
              AbortSignal.any([signal, AbortSignal.timeout(data.timeoutMs)]),
            ),
          catch: (cause) =>
            cause instanceof HttpClientError
              ? cause
              : new HttpClientError({ kind: "transport" }),
        }).pipe(
          Effect.timeoutFail({
            duration: data.timeoutMs,
            onTimeout: () => new HttpClientError({ kind: "transport" }),
          }),
        );
      }).pipe(Effect.withSpan("external-http.public-get")),
  });
}

export function publicHttpLayer() {
  return Layer.effect(
    PublicHttpClient,
    Effect.map(PublicDocumentHttpClient, (client) => ({
      get: (input) =>
        client.get(input).pipe(
          Effect.map((response) => ({
            status: response.status,
            body: Buffer.from(response.bytes).toString("utf8"),
            ...(response.etag ? { etag: response.etag } : {}),
          })),
        ),
    })),
  ).pipe(Layer.provide(publicDocumentHttpLayer()));
}
