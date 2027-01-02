import {
  normalizeDoi,
  OpenAlexId,
  type Document,
  type AcquisitionInput,
  type ScholarlyObservation,
} from "@baymax/contracts/knowledge-opportunities";
import { canonicalUrl, userScope } from "../sources/source.policy.ts";
export function workIdentity(document: Document) {
  const doi = normalizeDoi(
    document.content.doi ?? document.content.canonicalUrl,
  );
  const openAlex = OpenAlexId.safeParse(
    document.content.externalId ?? document.content.canonicalUrl,
  );
  return { doi, openAlexId: openAlex.success ? openAlex.data : undefined };
}
export function ownedCurrent(
  document: Document | undefined,
  userId: string,
  input: AcquisitionInput,
): document is Document {
  return (
    !!document &&
    document.scope === userScope(userId) &&
    document.content.access === "private" &&
    document.version === input.documentVersion
  );
}
export function sourceUrlPermitted(
  document: Document,
  input: AcquisitionInput,
  observations: readonly ScholarlyObservation[],
) {
  if (canonicalUrl(document.content.canonicalUrl) === input.url) return true;
  const { doi } = workIdentity(document);
  if (!doi) return false;
  return observations.some(
    (item) =>
      item.result.kind === "access" &&
      item.result.record.identity.doi === doi &&
      item.result.record.isOpen &&
      item.result.record.locations.some(
        (location) =>
          location.url === input.url &&
          (input.format === "pdf"
            ? location.kind === "pdf"
            : location.kind === "landing"),
      ),
  );
}
