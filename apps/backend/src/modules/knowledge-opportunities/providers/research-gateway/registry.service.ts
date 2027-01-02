import type { EmergingConfiguration } from "../emerging/registry.service.ts";
import type { AcquisitionConfiguration } from "../acquisition/registry.service.ts";
import { Effect, Layer } from "effect";
import type {
  GatewayCapability,
  SearchProvider,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  SearchRegistry,
  SearchProviderError,
  type SearchAdapter,
} from "@baymax/knowledge-opportunity-engine/research-gateway";
import { Connectors } from "@baymax/knowledge-opportunity-engine/connectors";
import { HttpClient } from "@baymax/clients/http";
import { defineSource } from "@baymax/knowledge-opportunity-engine/policies/sources";
import {
  braveSearch,
  exaSearch,
  searxSearch,
  puriliSearch,
} from "./search.client.ts";

export interface WebSearchAuthorization {
  readonly dailyLimit: number;
  readonly monthlyLimit: number;
  /** Explicitly attest account-specific retention and zero-paid-overage controls. */
  readonly authorized: boolean;
}
import {
  scholarlyQuota,
  type ScholarlyConfiguration,
} from "../scholarly/registry.service.ts";
import { discoverOpenAlex } from "../scholarly/openalex.client.ts";
import { paperDocument } from "@baymax/knowledge-opportunity-engine/policies/paper";
export interface SearchConfiguration
  extends ScholarlyConfiguration, EmergingConfiguration {
  readonly acquisition?: AcquisitionConfiguration;
  /** Explicit personal noncommercial attestation, no bulk index extraction. */
  readonly purili?: WebSearchAuthorization;
  readonly brave?: WebSearchAuthorization & { readonly apiKey: string };
  readonly exa?: WebSearchAuthorization & { readonly apiKey: string };
  readonly searxng?: WebSearchAuthorization & {
    readonly endpoint: string;
    readonly engines: string;
  };
}
function webCapability(
  provider: SearchProvider,
  config: WebSearchAuthorization | undefined,
): GatewayCapability {
  return {
    provider,
    capability: "web-search",
    enabled:
      config?.authorized === true &&
      config.dailyLimit > 0 &&
      config.monthlyLimit > 0,
    dailyLimit: config?.dailyLimit ?? 0,
    monthlyLimit: config?.monthlyLimit ?? 0,
    minimumIntervalMs: 1_000,
    evidence: "discovery-only",
  };
}
const unsupported = () =>
  Effect.fail(new SearchProviderError({ kind: "transport" }));
export function searchRegistryLayer(config: SearchConfiguration = {}) {
  return Layer.effect(
    SearchRegistry,
    Effect.gen(function* () {
      const connectors = yield* Connectors;
      const http = yield* HttpClient;
      function scholarly(kind: "crossref" | "arxiv"): SearchAdapter {
        return {
          capability: {
            provider: kind,
            capability: "scholarly-metadata",
            enabled: true,
            dailyLimit: 30,
            monthlyLimit: 300,
            minimumIntervalMs: kind === "arxiv" ? 3_000 : 1_000,
            evidence: kind === "arxiv" ? "source-abstract" : "discovery-only",
          },
          search: (query, limit) => {
            // Existing connectors own protocol mapping and public HTTPS safety. No actual subscription is created here.
            const at = "1970-01-01T00:00:00.000Z";
            const source: Source = defineSource(
              "gateway",
              {
                kind,
                name: kind,
                access: "private",
                query:
                  kind === "arxiv"
                    ? 'all:"' + query.replace(/["\\]/g, " ") + '"'
                    : query,
              },
              at,
            );
            return connectors[kind].sync(source).pipe(
              Effect.map((batch) => batch.documents.slice(0, limit)),
              Effect.mapError(
                (error) =>
                  new SearchProviderError({
                    kind:
                      error.kind === "invalid-data" ||
                      error.kind === "provider-rate-limit"
                        ? error.kind
                        : "transport",
                  }),
              ),
            );
          },
        };
      }
      const { brave, exa, searxng } = config;
      const purili = config.purili
        ? {
            ...config.purili,
            dailyLimit: Math.min(12, config.purili.dailyLimit),
            monthlyLimit: Math.min(120, config.purili.monthlyLimit),
          }
        : undefined;
      return {
        crossref: scholarly("crossref"),
        arxiv: scholarly("arxiv"),
        openalex: {
          capability: {
            ...scholarlyQuota("openalex", config.openalex),
            provider: "openalex",
            capability: "scholarly-metadata",
            evidence: "discovery-only",
          },
          search: (query, limit) =>
            discoverOpenAlex(http, query, limit, config.openalex?.apiKey).pipe(
              Effect.map((papers) => papers.map(paperDocument)),
            ),
          searchPapers: (query, limit) =>
            discoverOpenAlex(http, query, limit, config.openalex?.apiKey),
        },
        brave: {
          capability: webCapability("brave", brave),
          search: (query, limit) =>
            brave
              ? braveSearch(http, brave.apiKey, query, limit)
              : unsupported(),
        },
        exa: {
          capability: webCapability("exa", exa),
          search: (query, limit) =>
            exa ? exaSearch(http, exa.apiKey, query, limit) : unsupported(),
        },
        purili: {
          capability: webCapability("purili", purili),
          search: (query, limit) =>
            purili?.authorized
              ? puriliSearch(http, query, limit)
              : unsupported(),
        },
        searxng: {
          capability: webCapability("searxng", searxng),
          search: (query, limit) =>
            searxng
              ? searxSearch(
                  http,
                  searxng.endpoint,
                  searxng.engines,
                  query,
                  limit,
                )
              : unsupported(),
        },
      };
    }),
  );
}
