import type {
  DocumentInput,
  PaperIdentity,
  PaperRecord,
} from "@baymax/contracts/knowledge-opportunities";
export function paperUrl(identity: PaperIdentity): string {
  return identity.doi
    ? "https://doi.org/" + identity.doi
    : "https://openalex.org/" + identity.openAlexId;
}
export function paperDocument(paper: PaperRecord): DocumentInput {
  return {
    canonicalUrl: paperUrl(paper.identity),
    title: paper.title,
    type: "research_paper",
    access: "private",
    discoveryOnly: true,
    ...(paper.identity.doi ? { doi: paper.identity.doi } : {}),
    ...(paper.identity.openAlexId
      ? { externalId: paper.identity.openAlexId }
      : {}),
    authors: paper.authors.map((a) => a.name),
    references: paper.references.map(paperUrl),
  };
}
