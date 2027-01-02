import type { HttpClientService } from "@baymax/clients/http";
import { unpaywallResponse } from "./scholarly.validators.ts";
import { mapAccess } from "./scholarly.mappers.ts";
import { scholarlyRequest } from "./request.client.ts";
export function fetchAccess(
  http: HttpClientService,
  doi: string,
  contactEmail: string,
) {
  const url = new URL(
    "https://api.unpaywall.org/v2/" + encodeURIComponent(doi),
  );
  url.searchParams.set("email", contactEmail);
  return scholarlyRequest(http, { url, method: "GET" }, (data) =>
    mapAccess(unpaywallResponse.parse(data), doi),
  );
}
