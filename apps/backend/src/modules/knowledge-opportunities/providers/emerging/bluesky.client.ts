import type { HttpClientService } from "@baymax/clients/http";
import { emergingRequest } from "./request.client.ts";
import { blueskyResponse } from "./emerging.validators.ts";
import { mapBluesky } from "./emerging.mappers.ts";
export function searchBluesky(
  http: HttpClientService,
  query: string,
  limit: number,
) {
  const url = new URL(
    "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts",
  );
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("sort", "latest");
  return emergingRequest(http, { url, method: "GET" }, (value) =>
    mapBluesky(blueskyResponse.parse(value), limit),
  );
}
