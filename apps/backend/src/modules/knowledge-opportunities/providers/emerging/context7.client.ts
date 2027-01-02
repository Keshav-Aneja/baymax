import type { HttpClientService } from "@baymax/clients/http";
import { emergingRequest } from "./request.client.ts";
import { context7Response } from "./emerging.validators.ts";
import { mapContext7 } from "./emerging.mappers.ts";
export function searchContext7(
  http: HttpClientService,
  key: string,
  query: string,
  limit: number,
  library?: string,
  version?: string,
) {
  const url = new URL("https://context7.com/api/v3/search");
  url.searchParams.set("query", query);
  url.searchParams.set("type", "json");
  if (library) url.searchParams.set("library", library);
  if (version) url.searchParams.set("version", version);
  return emergingRequest(
    http,
    { url, method: "GET", headers: { Authorization: "Bearer " + key } },
    (value) => mapContext7(context7Response.parse(value), limit),
  );
}
