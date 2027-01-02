import type { HttpClientService } from "@baymax/clients/http";
import { emergingRequest } from "./request.client.ts";
import {
  githubResponse,
  githubRepository,
  githubRelease,
} from "./emerging.validators.ts";
import { mapGithub, mapGithubRelease } from "./emerging.mappers.ts";
export function searchGithub(
  http: HttpClientService,
  query: string,
  limit: number,
) {
  const url = new URL("https://api.github.com/search/repositories");
  url.searchParams.set("q", query);
  url.searchParams.set("per_page", String(limit));
  return emergingRequest(
    http,
    {
      url,
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Baymax research discovery",
      },
    },
    (value) => mapGithub(githubResponse.parse(value), limit),
  );
}

export function resolveGithub(
  http: HttpClientService,
  project: string,
  release = false,
) {
  const url = new URL(
    "https://api.github.com/repos/" +
      project.split("/").map(encodeURIComponent).join("/") +
      (release ? "/releases/latest" : ""),
  );
  return emergingRequest(
    http,
    {
      url,
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Baymax research discovery",
      },
    },
    (value) => {
      if (release) return mapGithubRelease(githubRelease.parse(value), project);
      const repo = githubRepository.parse(value);
      if (repo.full_name.toLowerCase() !== project.toLowerCase())
        throw Error("Unexpected repository identity");
      return mapGithub({ items: [repo] }, 1);
    },
  );
}
