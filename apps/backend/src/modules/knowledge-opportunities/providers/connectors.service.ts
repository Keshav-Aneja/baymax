import { Effect, Layer } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";
import {
  AcquisitionError,
  Connectors,
  type SourceConnector,
} from "@baymax/knowledge-opportunity-engine/connectors";
import { validateFeed } from "./feed.validators.ts";
import { feedDocuments } from "./feed.mappers.ts";
import { validateCrossref } from "./crossref.validators.ts";
import { crossrefDocuments } from "./crossref.mappers.ts";

const capabilities = {
  sync: true,
  search: false,
  metadata: true,
  fullText: false,
};
const searchCapabilities = { ...capabilities, search: true };
const unsupported = () =>
  Effect.fail(new AcquisitionError({ kind: "unsupported" }));

export const connectorsLayer = Layer.effect(
  Connectors,
  Effect.gen(function* () {
    const http = yield* PublicHttpClient;
    const get = (url: URL, etag?: string) =>
      http.get({ url, ...(etag ? { etag } : {}) }).pipe(
        Effect.mapError(
          (error) =>
            new AcquisitionError({
              kind: error.status === 429 ? "provider-rate-limit" : "transport",
            }),
        ),
      );
    const parse = <A>(fn: () => A) =>
      Effect.try({
        try: fn,
        catch: () => new AcquisitionError({ kind: "invalid-data" }),
      });
    const rss: SourceConnector = {
      capabilities,
      sync: (source) =>
        Effect.gen(function* () {
          if (source.definition.kind !== "rss") return yield* unsupported();
          const result = yield* get(
            new URL(source.definition.endpoint),
            source.etag,
          );
          if (result.status === 304)
            return {
              documents: [],
              ...(result.etag ? { etag: result.etag } : {}),
            };
          return yield* parse(() => ({
            documents: feedDocuments(validateFeed(result.body), source),
            ...(result.etag ? { etag: result.etag } : {}),
          }));
        }),
    };
    const crossref: SourceConnector = {
      capabilities: searchCapabilities,
      sync: (source) =>
        Effect.gen(function* () {
          if (source.definition.kind !== "crossref")
            return yield* unsupported();
          const url = new URL("https://api.crossref.org/works");
          url.searchParams.set("query.bibliographic", source.definition.query);
          url.searchParams.set("rows", "20");
          url.searchParams.set("cursor", source.cursor ?? "*");
          const result = yield* get(url);
          return yield* parse(() => {
            const parsed = validateCrossref(result.body);
            const documents = crossrefDocuments(parsed, source);
            return {
              documents,
              cursor:
                parsed.message.items.length < 20
                  ? "*"
                  : (parsed.message["next-cursor"] ?? "*"),
            };
          });
        }),
    };
    const arxiv: SourceConnector = {
      capabilities: searchCapabilities,
      sync: (source) =>
        Effect.gen(function* () {
          if (source.definition.kind !== "arxiv") return yield* unsupported();
          const start = Number(source.cursor ?? 0);
          const offset =
            Number.isSafeInteger(start) && start >= 0 && start <= 1000
              ? start
              : 0;
          const url = new URL("https://export.arxiv.org/api/query");
          url.searchParams.set("search_query", source.definition.query);
          url.searchParams.set("start", String(offset));
          url.searchParams.set("max_results", "20");
          const result = yield* get(url);
          return yield* parse(() => {
            const documents = feedDocuments(validateFeed(result.body), source);
            return {
              documents,
              cursor: documents.length < 20 ? "0" : String(offset + 20),
            };
          });
        }),
    };
    const manual: SourceConnector = {
      capabilities: {
        sync: false,
        search: false,
        metadata: true,
        fullText: false,
      },
      sync: unsupported,
    };
    return { rss, crossref, arxiv, manual, gateway: manual };
  }),
);
