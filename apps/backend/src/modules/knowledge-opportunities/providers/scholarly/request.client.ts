import { Effect } from "effect";
import type { HttpClientService, JsonRequest } from "@baymax/clients/http";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
export function scholarlyRequest<A>(
  http: HttpClientService,
  request: JsonRequest,
  parse: (data: unknown) => A,
) {
  return http
    .requestJson({ ...request, timeoutMs: 12000, maxResponseBytes: 1_000_000 })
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
      Effect.flatMap((data) =>
        Effect.try({
          try: () => parse(data),
          catch: () => new SearchProviderError({ kind: "invalid-data" }),
        }),
      ),
    );
}
