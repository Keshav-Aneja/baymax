import type { HttpClientService } from "@baymax/clients/http";
import type { HackerNewsFeed } from "@baymax/contracts/knowledge-opportunities";
import { emergingRequest } from "./request.client.ts";
import { hnFeedResponse, hnItemResponse } from "./emerging.validators.ts";
import { mapHnItem } from "./emerging.mappers.ts";
export function readHnFeed(
  http: HttpClientService,
  feed: HackerNewsFeed,
  limit: number,
) {
  const url = new URL(
    "https://hacker-news.firebaseio.com/v0/" + feed + "stories.json",
  );
  return emergingRequest(http, { url, method: "GET" }, (value) =>
    [...new Set(hnFeedResponse.parse(value))].slice(0, limit),
  );
}
export function readHnItem(
  http: HttpClientService,
  id: number,
  filter?: string,
) {
  const url = new URL(
    "https://hacker-news.firebaseio.com/v0/item/" + id + ".json",
  );
  return emergingRequest(http, { url, method: "GET" }, (value) =>
    mapHnItem(hnItemResponse.parse(value), id, filter),
  );
}
