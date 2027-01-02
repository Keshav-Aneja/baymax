import { Effect } from "effect";
import type { HttpClientService, JsonRequest } from "@baymax/clients/http";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
import {
  braveResponse,
  exaResponse,
  searxResponse,
} from "./search.validators.ts";
import { webCandidates } from "./search.mappers.ts";

function request(
  http: HttpClientService,
  data: JsonRequest,
  parse: (value: unknown) => readonly unknown[],
  limit: number,
) {
  return http
    .requestJson({ ...data, timeoutMs: 12_000, maxResponseBytes: 1_000_000 })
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
          try: () => webCandidates(parse(value), limit),
          catch: () => new SearchProviderError({ kind: "invalid-data" }),
        }),
      ),
    );
}
export function braveSearch(
  http: HttpClientService,
  apiKey: string,
  query: string,
  limit: number,
) {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(limit));
  url.searchParams.set("result_filter", "web");
  return request(
    http,
    { url, method: "GET", headers: { "X-Subscription-Token": apiKey } },
    (value) => braveResponse.parse(value).web?.results ?? [],
    limit,
  );
}
export function exaSearch(
  http: HttpClientService,
  apiKey: string,
  query: string,
  limit: number,
) {
  return request(
    http,
    {
      url: new URL("https://api.exa.ai/search"),
      method: "POST",
      headers: { "x-api-key": apiKey },
      body: { query, type: "lite", numResults: limit },
    },
    (value) => exaResponse.parse(value).results,
    limit,
  );
}
export function searxSearch(
  http: HttpClientService,
  endpoint: string,
  engines: string,
  query: string,
  limit: number,
) {
  const url = new URL(endpoint);
  url.searchParams.set("format", "json");
  url.searchParams.set("q", query);
  url.searchParams.set("engines", engines);
  return request(
    http,
    { url, method: "GET" },
    (value) => {
      const parsed = searxResponse.parse(value);
      if (parsed.unresponsive_engines?.length && !parsed.results.length)
        throw new Error("Upstream unavailable");
      return parsed.results;
    },
    limit,
  );
}

/** Keyless public index for explicitly attested personal, non-commercial use.
 * Return metadata leads only; never retain third-party snippets or request
 * indexed page text without a separate source-rights decision. */
export function puriliSearch(
  http: HttpClientService,
  query: string,
  limit: number,
) {
  const url = new URL("https://puri.li/api/search");
  url.searchParams.set("q", query);
  url.searchParams.set("page", "1");
  return request(
    http,
    {
      url,
      method: "GET",
      headers: { "User-Agent": "baymax-personal-research/1.0" },
    },
    (value) => exaResponse.parse(value).results,
    limit,
  );
}
