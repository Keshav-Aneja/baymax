import { Effect, Layer } from "effect";
import { HttpClient, type HttpClientService } from "@baymax/clients/http";
import { GithubDocumentProvider } from "@baymax/knowledge-opportunity-engine/github-document";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
import type { GithubDocumentRequest } from "@baymax/contracts/knowledge-opportunities/session-research";
import type { EmergingAuthorization } from "./registry.service.ts";
import {
  publicRepository,
  githubLicense,
  githubFile,
} from "./github-document.validators.ts";
import {
  pinnedUrl,
  verifyFile,
  selectedFragment,
} from "./github-document.mappers.ts";

function repoUrl(request: GithubDocumentRequest, suffix: string) {
  const repo = request.repository.split("/").map(encodeURIComponent).join("/");
  return new URL("https://api.github.com/repos/" + repo + suffix);
}
function get<A>(
  http: HttpClientService,
  url: URL,
  parse: (data: unknown) => A,
) {
  return http
    .requestJson({
      url,
      method: "GET",
      timeoutMs: 12_000,
      maxResponseBytes: 320_000,
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Baymax owner-authorized GitHub documents",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    })
    .pipe(
      Effect.mapError(
        (error) =>
          new SearchProviderError({
            kind:
              error.status === 429 || error.status === 403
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
export function githubDocumentProviderLayer(config?: EmergingAuthorization) {
  return Layer.effect(
    GithubDocumentProvider,
    Effect.map(HttpClient, (http) => ({
      quota: {
        enabled:
          config?.authorized === true &&
          config.dailyLimit > 0 &&
          config.monthlyLimit > 0,
        dailyLimit: Math.min(config?.dailyLimit ?? 0, 30),
        monthlyLimit: Math.min(config?.monthlyLimit ?? 0, 300),
        minimumIntervalMs: 1000,
      },
      publicRepository: (request) =>
        get(http, repoUrl(request, ""), (data) => {
          const parsed = publicRepository.parse(data);
          if (parsed.full_name.toLowerCase() !== request.repository)
            throw new Error("Unexpected repository");
          return true as const;
        }),
      license: (request) => {
        const url = repoUrl(request, "/license");
        url.searchParams.set("ref", request.commitSha);
        return get(http, url, (data) => {
          const parsed = githubLicense.parse(data);
          verifyFile(parsed, request, parsed.path);
          return {
            license: parsed.license.spdx_id,
            url: pinnedUrl(request, parsed.path),
          };
        });
      },
      fragment: (request, license) => {
        const url = repoUrl(
          request,
          "/contents/" +
            request.path.split("/").map(encodeURIComponent).join("/"),
        );
        url.searchParams.set("ref", request.commitSha);
        return get(http, url, (data) =>
          selectedFragment(githubFile.parse(data), request, license),
        );
      },
    })),
  );
}
