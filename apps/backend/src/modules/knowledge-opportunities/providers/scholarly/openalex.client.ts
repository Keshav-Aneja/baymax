import type { HttpClientService } from "@baymax/clients/http";
import type { PaperIdentity } from "@baymax/contracts/knowledge-opportunities";
import {
  openAlexWork,
  openAlexSearchResponse,
} from "./scholarly.validators.ts";
import { mapOpenAlex } from "./scholarly.mappers.ts";
import { scholarlyRequest } from "./request.client.ts";
const fields =
  "id,doi,title,display_name,publication_year,authorships,referenced_works,related_works,is_retracted";
function headers(key?: string) {
  return key ? { Authorization: "Bearer " + key } : {};
}
export function discoverOpenAlex(
  http: HttpClientService,
  query: string,
  limit: number,
  key?: string,
) {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", query);
  url.searchParams.set("per_page", String(limit));
  url.searchParams.set("select", fields);
  return scholarlyRequest(
    http,
    { url, method: "GET", headers: headers(key) },
    (data) =>
      openAlexSearchResponse
        .parse(data)
        .results.slice(0, limit)
        .map(mapOpenAlex),
  );
}
export function resolveOpenAlex(
  http: HttpClientService,
  identity: PaperIdentity,
  key?: string,
) {
  const url = new URL(
    "https://api.openalex.org/works/" +
      (identity.openAlexId ?? "doi:" + encodeURIComponent(identity.doi ?? "")),
  );
  url.searchParams.set("select", fields);
  return scholarlyRequest(
    http,
    { url, method: "GET", headers: headers(key) },
    (data) => {
      const work = mapOpenAlex(openAlexWork.parse(data));
      if (
        (identity.doi && work.identity.doi !== identity.doi) ||
        (identity.openAlexId &&
          work.identity.openAlexId !== identity.openAlexId)
      )
        throw new Error("Unexpected identity");
      return work;
    },
  );
}
