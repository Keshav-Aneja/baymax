import { createHash } from "node:crypto";
import {
  evidenceSegments,
  suspicious,
} from "@baymax/contracts/knowledge-opportunities/evidence-text";
export { suspicious };
import type {
  EvidencePassage,
  RetrievedDocument,
} from "@baymax/contracts/research-curation";

export function evidenceId(prefix: string, parts: unknown): string {
  return (
    prefix +
    "-" +
    createHash("sha256")
      .update(JSON.stringify(parts))
      .digest("hex")
      .slice(0, 32)
  );
}
export function normalizeAssertion(text: string) {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ");
}
export function extractPassages(
  documents: RetrievedDocument[],
): EvidencePassage[] {
  const all: EvidencePassage[] = [];
  for (const { document, sourceIds } of new Map(
    documents.map((item) => [
      item.document.id + ":" + item.document.version,
      item,
    ]),
  ).values()) {
    if (document.content.discoveryOnly) continue;
    for (const field of ["title", "description"] as const) {
      const value = document.content[field];
      if (!value) continue;
      for (const part of evidenceSegments(value)) {
        const normalized = normalizeAssertion(part.text);
        all.push({
          id: evidenceId("passage", [
            document.id,
            document.version,
            field,
            part.start,
            part.end,
          ]),
          documentId: document.id,
          documentVersion: document.version,
          scope: document.scope,
          sourceIds,
          field,
          ...part,
          canonicalUrl: document.content.canonicalUrl,
          documentType: document.content.type,
          // Identical wording and canonical DOI are not independent corroboration.
          independenceGroupId: evidenceId(
            "group",
            document.content.doi?.toLowerCase() ?? normalized,
          ),
          quarantined: suspicious(part.text),
        });
      }
    }
  }
  return all.slice(0, 400);
}
export function matchesOriginal(
  passage: EvidencePassage,
  document: RetrievedDocument["document"],
) {
  return (
    passage.documentId === document.id &&
    passage.documentVersion === document.version &&
    passage.scope === document.scope &&
    document.content[passage.field]?.slice(passage.start, passage.end) ===
      passage.text
  );
}
