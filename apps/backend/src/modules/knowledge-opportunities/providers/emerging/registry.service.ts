import { Effect, Layer } from "effect";
import { HttpClient } from "@baymax/clients/http";
import { Connectors } from "@baymax/knowledge-opportunity-engine/connectors";
import { EmergingRegistry } from "@baymax/knowledge-opportunity-engine/emerging";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
import { defineSource } from "@baymax/knowledge-opportunity-engine/policies/sources";
import type {
  EmergingProvider,
  EmergingResult,
} from "@baymax/contracts/knowledge-opportunities";
import { searchGithub, resolveGithub } from "./github.client.ts";
import { readHnFeed, readHnItem } from "./hackernews.client.ts";
import { searchBluesky } from "./bluesky.client.ts";
import { searchContext7 } from "./context7.client.ts";
import { mapRss } from "./emerging.mappers.ts";
export interface EmergingAuthorization {
  readonly authorized: boolean;
  readonly dailyLimit: number;
  readonly monthlyLimit: number;
}
export interface EmergingConfiguration {
  readonly github?: EmergingAuthorization;
  readonly githubDocument?: EmergingAuthorization;
  readonly githubRawDocument?: EmergingAuthorization;
  readonly hackernews?: EmergingAuthorization;
  readonly bluesky?: EmergingAuthorization;
  readonly context7?: EmergingAuthorization & { readonly apiKey: string };
  readonly rssDiscovery?: EmergingAuthorization;
}
function quota(provider: EmergingProvider, config?: EmergingAuthorization) {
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
export function emergingRegistryLayer(config: EmergingConfiguration = {}) {
  return Layer.effect(
    EmergingRegistry,
    Effect.gen(function* () {
      const http = yield* HttpClient,
        connectors = yield* Connectors;
      return {
        github: {
          quota: quota("github", config.github),
          execute: (input) =>
            input.kind === "github"
              ? Effect.map(
                  searchGithub(http, input.query, input.limit),
                  (signals): EmergingResult => ({ kind: "signals", signals }),
                )
              : input.kind === "github-project" ||
                  input.kind === "github-release"
                ? Effect.map(
                    resolveGithub(
                      http,
                      input.project,
                      input.kind === "github-release",
                    ),
                    (signals): EmergingResult => ({ kind: "signals", signals }),
                  )
                : invalid(),
        },
        hackernews: {
          quota: quota("hackernews", config.hackernews),
          execute: (input) =>
            input.kind === "hn-feed"
              ? Effect.map(
                  readHnFeed(http, input.feed, input.limit),
                  (ids): EmergingResult => ({ kind: "feed-ids", ids }),
                )
              : input.kind === "hn-item"
                ? Effect.map(
                    readHnItem(http, input.id, input.filter),
                    (signals): EmergingResult => ({ kind: "signals", signals }),
                  )
                : invalid(),
        },
        bluesky: {
          quota: quota("bluesky", config.bluesky),
          execute: (input) =>
            input.kind === "bluesky"
              ? Effect.map(
                  searchBluesky(http, input.query, input.limit),
                  (signals): EmergingResult => ({ kind: "signals", signals }),
                )
              : invalid(),
        },
        context7: {
          quota: quota("context7", config.context7),
          execute: (input) =>
            input.kind === "context7" && config.context7
              ? Effect.map(
                  searchContext7(
                    http,
                    config.context7.apiKey,
                    input.query,
                    input.limit,
                    input.library,
                    input.version,
                  ),
                  (signals): EmergingResult => ({ kind: "signals", signals }),
                )
              : invalid(),
        },
        "rss-discovery": {
          quota: quota("rss-discovery", config.rssDiscovery),
          execute: (input) =>
            input.kind === "rss"
              ? connectors.rss
                  .sync(
                    defineSource(
                      "ephemeral",
                      {
                        kind: "rss",
                        name: "Authorized feed discovery",
                        endpoint: input.url,
                        access: "private",
                      },
                      "1970-01-01T00:00:00.000Z",
                    ),
                  )
                  .pipe(
                    Effect.map(
                      (batch) =>
                        ({
                          kind: "signals",
                          signals: mapRss(batch.documents, input.limit),
                        }) satisfies EmergingResult,
                    ),
                    Effect.mapError(
                      (error) =>
                        new SearchProviderError({
                          kind:
                            error.kind === "provider-rate-limit"
                              ? "provider-rate-limit"
                              : error.kind === "invalid-data"
                                ? "invalid-data"
                                : "transport",
                        }),
                    ),
                  )
              : invalid(),
        },
      };
    }),
  );
}
