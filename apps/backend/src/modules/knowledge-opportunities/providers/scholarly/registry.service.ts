import { Effect, Layer } from "effect";
import { HttpClient } from "@baymax/clients/http";
import {
  ScholarlyRegistry,
  type ScholarlyQuota,
} from "@baymax/knowledge-opportunity-engine/scholarly";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
import type {
  ScholarlyProvider,
  ScholarlyResult,
} from "@baymax/contracts/knowledge-opportunities";
import { discoverOpenAlex, resolveOpenAlex } from "./openalex.client.ts";
import { resolveCrossref, statusCrossref } from "./crossref.client.ts";
import { fetchCitations } from "./opencitations.client.ts";
import { fetchAccess } from "./unpaywall.client.ts";
export interface ScholarAuthorization {
  readonly authorized: boolean;
  readonly dailyLimit: number;
  readonly monthlyLimit: number;
}
export interface ScholarlyConfiguration {
  readonly openalex?: ScholarAuthorization & { readonly apiKey?: string };
  readonly scholarlyCrossref?: ScholarAuthorization;
  readonly opencitations?: ScholarAuthorization & { readonly token?: string };
  readonly unpaywall?: ScholarAuthorization & { readonly contactEmail: string };
}
export function scholarlyQuota(
  provider: ScholarlyProvider,
  config?: ScholarAuthorization,
): ScholarlyQuota {
  const dailyLimit = Math.min(config?.dailyLimit ?? 0, 30);
  const monthlyLimit = Math.min(config?.monthlyLimit ?? 0, 300);
  return {
    provider,
    dailyLimit,
    monthlyLimit,
    minimumIntervalMs: 1000,
    enabled: config?.authorized === true && dailyLimit > 0 && monthlyLimit > 0,
  };
}
const invalid = () =>
  Effect.fail(new SearchProviderError({ kind: "invalid-data" }));
export function scholarlyRegistryLayer(config: ScholarlyConfiguration = {}) {
  return Layer.effect(
    ScholarlyRegistry,
    Effect.gen(function* () {
      const http = yield* HttpClient;
      return {
        openalex: {
          quota: scholarlyQuota("openalex", config.openalex),
          execute: (input) =>
            input.kind === "discover"
              ? Effect.map(
                  discoverOpenAlex(
                    http,
                    input.query,
                    input.limit,
                    config.openalex?.apiKey,
                  ),
                  (papers): ScholarlyResult => ({ kind: "papers", papers }),
                )
              : input.kind === "resolve"
                ? Effect.map(
                    resolveOpenAlex(
                      http,
                      input.identity,
                      config.openalex?.apiKey,
                    ),
                    (paper): ScholarlyResult => ({
                      kind: "papers",
                      papers: [paper],
                    }),
                  )
                : invalid(),
        },
        crossref: {
          quota: scholarlyQuota("crossref", config.scholarlyCrossref),
          execute: (input) =>
            input.kind === "status"
              ? Effect.map(
                  statusCrossref(http, input.doi),
                  (record): ScholarlyResult => ({ kind: "status", record }),
                )
              : input.kind === "resolve" &&
                  input.identity.doi &&
                  !input.identity.openAlexId
                ? Effect.map(
                    resolveCrossref(http, input.identity.doi),
                    (paper): ScholarlyResult => ({
                      kind: "papers",
                      papers: [paper],
                    }),
                  )
                : invalid(),
        },
        opencitations: {
          quota: scholarlyQuota("opencitations", config.opencitations),
          execute: (input) =>
            input.kind === "citations"
              ? Effect.map(
                  fetchCitations(
                    http,
                    input.doi,
                    input.direction,
                    config.opencitations?.token,
                  ),
                  (edges): ScholarlyResult => ({
                    kind: "citations",
                    root: input.doi,
                    edges,
                  }),
                )
              : invalid(),
        },
        unpaywall: {
          quota: scholarlyQuota("unpaywall", config.unpaywall),
          execute: (input) =>
            input.kind === "access" && config.unpaywall
              ? Effect.map(
                  fetchAccess(http, input.doi, config.unpaywall.contactEmail),
                  (record): ScholarlyResult => ({ kind: "access", record }),
                )
              : invalid(),
        },
      };
    }),
  );
}
