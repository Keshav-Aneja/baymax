import type { HttpClientService } from "@baymax/clients/http";
import { crossrefWork } from "./scholarly.validators.ts";
import { mapCrossref, mapCrossrefStatus } from "./scholarly.mappers.ts";
import { scholarlyRequest } from "./request.client.ts";
import { Doi } from "@baymax/contracts/knowledge-opportunities";
function fetchWork(http: HttpClientService, doi: string) {
  return scholarlyRequest(
    http,
    {
      url: new URL("https://api.crossref.org/works/" + encodeURIComponent(doi)),
      method: "GET",
    },
    (data) => {
      const work = crossrefWork.parse(data);
      if (Doi.parse(work.message.DOI) !== doi)
        throw new Error("Unexpected identity");
      return work;
    },
  );
}
import { Effect } from "effect";
import { SearchProviderError } from "@baymax/knowledge-opportunity-engine/research-gateway";
function mapSafely<A, B>(
  effect: Effect.Effect<A, SearchProviderError>,
  map: (a: A) => B,
) {
  return effect.pipe(
    Effect.flatMap((a) =>
      Effect.try({
        try: () => map(a),
        catch: () => new SearchProviderError({ kind: "invalid-data" }),
      }),
    ),
  );
}
export const resolveCrossref = (http: HttpClientService, doi: string) =>
  mapSafely(fetchWork(http, doi), mapCrossref);
export const statusCrossref = (http: HttpClientService, doi: string) =>
  mapSafely(fetchWork(http, doi), mapCrossrefStatus);
