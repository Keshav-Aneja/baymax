import { isAbsolute } from "node:path";
import {
  parseAlternate,
  type LocalParserConfiguration,
} from "./alternate-parser.service.ts";
import type { DocumentParser } from "@baymax/contracts/knowledge-opportunities";
import { createHash } from "node:crypto";
import { Effect, Layer } from "effect";
import { PublicDocumentHttpClient } from "@baymax/clients/http";
import {
  AcquisitionProvider,
  AcquisitionError,
} from "@baymax/knowledge-opportunity-engine/acquisition";
import { parseDocument } from "./parser.service.ts";
export interface AcquisitionConfiguration {
  readonly authorized: boolean;
  readonly dailyLimit: number;
  readonly monthlyLimit: number;
  readonly localParsers?: LocalParserConfiguration;
  readonly renderBrowserExecutable?: string;
}
export function acquisitionProviderLayer(config?: AcquisitionConfiguration) {
  return Layer.effect(
    AcquisitionProvider,
    Effect.gen(function* () {
      const http = yield* PublicDocumentHttpClient;
      const dailyLimit = Math.min(config?.dailyLimit ?? 0, 20),
        monthlyLimit = Math.min(config?.monthlyLimit ?? 0, 200);
      const local =
        config?.localParsers && isAbsolute(config.localParsers.pythonExecutable)
          ? config.localParsers
          : undefined;
      const render =
        config?.renderBrowserExecutable &&
        isAbsolute(config.renderBrowserExecutable)
          ? config.renderBrowserExecutable
          : undefined;
      const parsers: DocumentParser[] = [
        "readability",
        "pdfjs",
        ...(local ? ["trafilatura" as const] : []),
        ...(local?.doclingArtifacts ? ["docling" as const] : []),
        ...(render ? ["rendered-html" as const] : []),
      ];
      const parseSlots = yield* Effect.makeSemaphore(1);
      return {
        quota: {
          enabled:
            config?.authorized === true && dailyLimit > 0 && monthlyLimit > 0,
          dailyLimit,
          monthlyLimit,
          minimumIntervalMs: 1000,
        },
        parsers,
        read: (input) =>
          Effect.gen(function* () {
            const parser =
              input.parser ??
              (input.format === "html" ? "readability" : "pdfjs");
            if (!parsers.includes(parser) || parser === "grobid")
              return yield* Effect.fail(
                new AcquisitionError({ kind: "parser-unavailable" }),
              );
            if (
              (input.format === "html") !==
              ["readability", "trafilatura", "rendered-html"].includes(parser)
            )
              return yield* Effect.fail(
                new AcquisitionError({ kind: "unsupported-format" }),
              );
            const accept =
              input.format === "html"
                ? "text/html, application/xhtml+xml"
                : "application/pdf";
            const result = yield* http
              .get({
                url: new URL(input.url),
                accept,
                maxBytes: input.format === "html" ? 1_000_000 : 5_000_000,
                timeoutMs: 12000,
              })
              .pipe(
                Effect.mapError(
                  (err) =>
                    new AcquisitionError({
                      kind:
                        err.status === 429 || err.status === 402
                          ? "provider-rate-limit"
                          : err.kind === "invalid-request"
                            ? "invalid-data"
                            : "transport",
                    }),
                ),
              );
            if (
              result.status !== 200 ||
              result.bytes.length === 0 ||
              result.bytes.length >
                (input.format === "html" ? 1_000_000 : 5_000_000) ||
              !(input.format === "html"
                ? ["text/html", "application/xhtml+xml"].includes(
                    result.mediaType,
                  )
                : result.mediaType === "application/pdf")
            )
              return yield* Effect.fail(
                new AcquisitionError({ kind: "unsupported-format" }),
              );
            const bodyDigest = createHash("sha256")
              .update(result.bytes)
              .digest("hex");
            const parse =
              parser === "trafilatura" || parser === "docling"
                ? local
                  ? parseAlternate(parser, result.bytes, local)
                  : Effect.fail(
                      new AcquisitionError({ kind: "parser-unavailable" }),
                    )
                : parseDocument(parser, result.bytes, input.url, render);
            const document = yield* parseSlots
              .withPermits(1)(parse)
              .pipe(
                Effect.timeoutFail({
                  duration: 40000,
                  onTimeout: () => new AcquisitionError({ kind: "extraction" }),
                }),
              );
            return { bodyDigest, document };
          }),
      };
    }),
  );
}
