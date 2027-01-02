import type { HttpClientService } from "@baymax/clients/http";
import { citationResponse } from "./scholarly.validators.ts";
import { mapCitations } from "./scholarly.mappers.ts";
import { scholarlyRequest } from "./request.client.ts";
export function fetchCitations(
  http: HttpClientService,
  doi: string,
  direction: "references" | "citations",
  token?: string,
) {
  return scholarlyRequest(
    http,
    {
      url: new URL(
        "https://api.opencitations.net/index/v2/" +
          direction +
          "/doi:" +
          encodeURIComponent(doi),
      ),
      method: "GET",
      headers: token ? { authorization: token } : {},
    },
    (data) => mapCitations(citationResponse.parse(data), doi, direction),
  );
}
