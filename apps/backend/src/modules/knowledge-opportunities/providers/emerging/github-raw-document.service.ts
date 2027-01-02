import { createHash } from "node:crypto";
import { Effect, Layer } from "effect";
import { PinnedGithubTextClient } from "@baymax/clients/http";
import { GithubRawDocumentProvider } from "@baymax/knowledge-opportunity-engine/github-document";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
import {
  GithubRawDocumentRequest,
  type GithubDocumentRequest,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import type { EmergingAuthorization } from "./registry.service.ts";
import { pinnedUrl, selectTextFragment } from "./github-document.mappers.ts";

function decode(bytes: Uint8Array) {
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  if (text.includes("\0")) throw new Error("Binary source");
  return text;
}
function checkRootLicense(
  text: string,
  expected: GithubRawDocumentRequest["expectedLicense"],
) {
  const compact = text.replace(/\s+/g, " ").trim().toLowerCase();
  // The pinned root license must be an identifiable standard permission
  // grant; an arbitrary SPDX filename or repository label is insufficient.
  if (expected === "Apache-2.0") {
    const header = "apache license version 2.0, january 2004";
    const index = compact.indexOf(header);
    const prefix = compact.slice(0, index);
    if (
      index < 0 ||
      (index !== 0 &&
        (!prefix.startsWith("copyright ") || prefix.length > 300)) ||
      !compact.includes(
        "terms and conditions for use, reproduction, and distribution",
      ) ||
      !compact.includes("grant of copyright license") ||
      !compact.includes("grant of patent license") ||
      !compact.includes("limitations under the license")
    )
      throw new Error("Unknown Apache-2.0 root license");
  } else if (expected === "BSD-3-Clause") {
    // Match the actual standard BSD three-clause grant, not an SPDX
    // label, a permissive-looking excerpt, or a two-clause license.
    const grant =
      "redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:";
    const parts = [
      grant,
      "redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.",
      "redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.",
      "neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.",
      'this software is provided by the copyright holders and contributors "as is" and any express or implied warranties, including, but not limited to, the implied warranties of merchantability and fitness for a particular purpose are disclaimed. in no event shall the copyright holder or contributors be liable for any direct, indirect, incidental, special, exemplary, or consequential damages (including, but not limited to, procurement of substitute goods or services; loss of use, data, or profits; or business interruption) however caused and on any theory of liability, whether in contract, strict liability, or tort (including negligence or otherwise) arising in any way out of the use of this software, even if advised of the possibility of such damage.',
    ];
    const index = compact.indexOf(grant);
    const prefix = compact.slice(0, index).trim();
    const body = compact.slice(index).replace(/\s+(?:\*|-|[123]\.)\s+/g, " ");
    if (
      index < 0 ||
      !/^bsd[ -]3-clause license copyright .{1,300} all rights reserved\.$/.test(
        prefix,
      ) ||
      body !== parts.join(" ")
    )
      throw new Error("Unknown BSD-3-Clause root license");
  } else if (
    !compact.includes("permission is hereby granted, free of charge") ||
    !compact.includes("to deal in the software without restriction") ||
    !compact.includes("the software is provided") ||
    !compact.includes("without warranty of any kind") ||
    !compact.includes("copyright notice and this permission notice")
  )
    throw new Error("Unknown MIT root license");
  return expected;
}

export function githubRawDocumentProviderLayer(config?: EmergingAuthorization) {
  return Layer.effect(
    GithubRawDocumentProvider,
    Effect.map(PinnedGithubTextClient, (http) => {
      function read(request: GithubDocumentRequest, path: string) {
        return http
          .read({
            repository: request.repository,
            commitSha: request.commitSha,
            path,
          })
          .pipe(
            Effect.mapError(
              (error) =>
                new SearchProviderError({
                  kind:
                    error.status === 403 || error.status === 429
                      ? "provider-rate-limit"
                      : error.kind === "invalid-request"
                        ? "invalid-data"
                        : "transport",
                }),
            ),
          );
      }
      const parse = <A>(fn: () => A) =>
        Effect.try({
          try: fn,
          catch: () => new SearchProviderError({ kind: "invalid-data" }),
        });
      return {
        quota: {
          enabled:
            config?.authorized === true &&
            config.dailyLimit > 0 &&
            config.monthlyLimit > 0,
          dailyLimit: Math.min(config?.dailyLimit ?? 0, 30),
          monthlyLimit: Math.min(config?.monthlyLimit ?? 0, 300),
          minimumIntervalMs: 1000,
        },
        license: (request) =>
          Effect.gen(function* () {
            const scoped = yield* parse(() =>
              GithubRawDocumentRequest.parse(request),
            );
            const bytes = yield* read(request, "LICENSE");
            return yield* parse(() => ({
              license: checkRootLicense(decode(bytes), scoped.expectedLicense),
              url: pinnedUrl(request, "LICENSE"),
              sha256: createHash("sha256").update(bytes).digest("hex"),
            }));
          }),
        fragment: (request, license) =>
          Effect.gen(function* () {
            const scoped = yield* parse(() =>
              GithubRawDocumentRequest.parse(request),
            );
            if (license !== scoped.expectedLicense)
              return yield* Effect.fail(
                new SearchProviderError({ kind: "invalid-data" }),
              );
            const bytes = yield* read(request, request.path);
            return yield* parse(() => {
              const sha256 = createHash("sha256").update(bytes).digest("hex");
              const blobSha = createHash("sha1")
                .update("blob " + bytes.length + "\0")
                .update(bytes)
                .digest("hex");
              if (
                (scoped.expectedSha256 && scoped.expectedSha256 !== sha256) ||
                (scoped.expectedBlobSha && scoped.expectedBlobSha !== blobSha)
              )
                throw new Error("Pinned source digest mismatch");
              return {
                text: selectTextFragment(decode(bytes), request, license),
                blobSha,
                sha256,
              };
            });
          }),
      };
    }),
  );
}
