import type { HttpClientService, JsonRequest } from "@baymax/clients/http";
import { Effect } from "effect";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
export function emergingRequest<A>(
  http: HttpClientService,
  request: JsonRequest,
  parse: (value: unknown) => A,
) {
  return http
    .requestJson({ ...request, timeoutMs: 10000, maxResponseBytes: 1_000_000 })
    .pipe(
      Effect.mapError(
        (error) =>
          new SearchProviderError({
            kind:
              error.status === 429 || error.status === 402
                ? "provider-rate-limit"
                : error.kind === "invalid-json"
                  ? "invalid-data"
                  : "transport",
          }),
      ),
      Effect.flatMap((value) =>
        Effect.try({
          try: () => parse(value),
          catch: () => new SearchProviderError({ kind: "invalid-data" }),
        }),
      ),
    );
}
