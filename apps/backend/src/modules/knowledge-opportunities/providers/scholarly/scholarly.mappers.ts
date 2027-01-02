import type { z } from "zod";
import {
  AccessLocation,
  CitationEdge,
  Doi,
  OpenAlexId,
  OpenAccessRecord,
  PaperRecord,
  ScholarlyAuthor,
  ScholarlyStatus,
  normalizeDoi,
  type PaperIdentity,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  openAlexWork,
  crossrefWork,
  citationResponse,
  unpaywallResponse,
} from "./scholarly.validators.ts";
const doiOf = (v: string | null | undefined) =>
  v ? normalizeDoi(v) : undefined;
const oaOf = (v: string) => {
  const id = OpenAlexId.safeParse(v);
  return id.success ? id.data : undefined;
};
function author(
  name: string | null | undefined,
  orcid?: string | null,
  oa?: string | null,
) {
  const result = ScholarlyAuthor.safeParse({
    name: name?.trim().slice(0, 200),
    orcid: orcid?.replace(/^https:\/\/orcid\.org\//, "") || undefined,
    openAlexId: oa?.replace(/^https:\/\/openalex\.org\//, "") || undefined,
  });
  return result.success ? [result.data] : [];
}
function oaIdentities(
  ids: readonly string[] | null | undefined,
): PaperIdentity[] {
  return [...new Set((ids ?? []).flatMap((v) => oaOf(v) ?? []))]
    .slice(0, 50)
    .map((openAlexId) => ({ openAlexId }));
}
export function mapOpenAlex(raw: z.infer<typeof openAlexWork>): PaperRecord {
  const openAlexId = OpenAlexId.parse(raw.id);
  return PaperRecord.parse({
    identity: { openAlexId, doi: doiOf(raw.doi) },
    title: (raw.title ?? raw.display_name)?.trim().slice(0, 500),
    authors: (raw.authorships ?? [])
      .flatMap(({ author: a }) => author(a.display_name, a.orcid, a.id))
      .slice(0, 50),
    publishedYear: raw.publication_year ?? undefined,
    references: oaIdentities(raw.referenced_works),
    related: oaIdentities(raw.related_works),
    versions: [],
    warnings: raw.is_retracted
      ? [{ kind: "retracted", source: "openalex" }]
      : [],
  });
}
export function mapCrossrefStatus(
  raw: z.infer<typeof crossrefWork>,
): ScholarlyStatus {
  const doi = Doi.parse(raw.message.DOI);
  const findings = (raw.message["updated-by"] ?? [])
    .flatMap((update) => {
      const kind = update.type.toLowerCase().replaceAll("_", "-");
      const mapped =
        kind === "retraction"
          ? "retracted"
          : kind === "correction"
            ? "corrected"
            : kind === "expression-of-concern"
              ? "expression-of-concern"
              : undefined;
      if (!mapped) return [];
      const source = update.source?.toLowerCase().replaceAll(" ", "-");
      return [
        {
          kind: mapped,
          source:
            source === "retraction-watch"
              ? "retraction-watch"
              : source === "publisher"
                ? "publisher"
                : "unspecified",
          noticeDoi: doiOf(update.DOI),
        },
      ];
    })
    .slice(0, 30);
  return ScholarlyStatus.parse({
    identity: { doi },
    findings,
    coverage: "provider-reported-only",
  });
}
export function mapCrossref(raw: z.infer<typeof crossrefWork>): PaperRecord {
  const m = raw.message;
  const status = mapCrossrefStatus(raw);
  const relations = [
    ["is-preprint-of", "preprint-of"],
    ["has-preprint", "has-preprint"],
    ["is-version-of", "version-of"],
    ["has-version", "has-version"],
  ] as const;
  return PaperRecord.parse({
    identity: status.identity,
    title: m.title?.[0]?.trim().slice(0, 500),
    authors: (m.author ?? [])
      .flatMap((a) =>
        author(
          a.name ?? [a.given, a.family].filter(Boolean).join(" "),
          a.ORCID,
        ),
      )
      .slice(0, 50),
    publishedYear: m.published?.["date-parts"][0]?.[0],
    references: [
      ...new Set((m.reference ?? []).flatMap((r) => doiOf(r.DOI) ?? [])),
    ]
      .slice(0, 50)
      .map((doi) => ({ doi })),
    related: [],
    versions: relations
      .flatMap(([key, relation]) =>
        (m.relation?.[key] ?? []).flatMap((r) => {
          const doi = r["id-type"] === "doi" ? doiOf(r.id) : undefined;
          return doi ? [{ relation, identity: { doi } }] : [];
        }),
      )
      .slice(0, 30),
    warnings: status.findings,
  });
}
function pidDoi(value: string) {
  return (
    value
      .split(/;\s*/)
      .map((v) => v.trim())
      .filter((v) => /^doi:/i.test(v))
      .map(doiOf)
      .find(Boolean) ?? doiOf(value)
  );
}
export function mapCitations(
  raw: z.infer<typeof citationResponse>,
  root: string,
  direction: "references" | "citations",
) {
  const edges = new Map<string, CitationEdge>();
  for (const row of raw) {
    const citing = pidDoi(row.citing),
      cited = pidDoi(row.cited);
    if (!citing || !cited) continue;
    if ((direction === "references" ? citing : cited) !== root)
      throw new Error("Unexpected citation root");
    if (citing === cited) continue;
    edges.set(citing + "|" + cited, CitationEdge.parse({ citing, cited }));
    if (edges.size >= 50) break;
  }
  return [...edges.values()];
}
export function mapAccess(
  raw: z.infer<typeof unpaywallResponse>,
  doi: string,
): OpenAccessRecord {
  if (Doi.parse(raw.doi) !== doi) throw new Error("Unexpected work identity");
  const locations = new Map<string, AccessLocation>();
  for (const item of raw.oa_locations ?? []) {
    for (const [kind, url] of [
      ["landing", item.url_for_landing_page],
      ["pdf", item.url_for_pdf],
    ] as const) {
      const result = AccessLocation.safeParse({
        url,
        kind,
        license: item.license || undefined,
        version: [
          "publishedVersion",
          "acceptedVersion",
          "submittedVersion",
        ].includes(item.version ?? "")
          ? item.version
          : "unknown",
        rights: "candidate-not-authorized-for-fetch",
      });
      if (
        result.success &&
        !locations.has(result.data.url) &&
        locations.size < 10
      )
        locations.set(result.data.url, result.data);
    }
  }
  return OpenAccessRecord.parse({
    identity: { doi },
    isOpen: raw.is_oa,
    locations: raw.is_oa ? [...locations.values()] : [],
  });
}
