import { createHash } from "node:crypto";
import type {
  Document,
  RoutingPlanInput,
  ToolProvider,
} from "@baymax/contracts/knowledge-opportunities";
import {
  GithubDocumentLocator,
  type ResourceNeed,
  type SessionCriterion,
  type SessionResearchRequest,
  type SessionSearchFocus,
  type SessionResource,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import {
  evidenceSegments,
  suspicious,
} from "@baymax/contracts/knowledge-opportunities/evidence-text";
import { classifyEvidence } from "../discovery/evidence-eligibility.policy.ts";
import { defineSource } from "../sources/source.policy.ts";
import { phraseWeight } from "./session-research-relevance.policy.ts";

const routes: Record<ResourceNeed, readonly ToolProvider[]> = {
  foundations: ["brave", "exa", "searxng", "purili", "context7"],
  documentation: ["context7", "brave", "exa", "searxng", "purili"],
  "engineering-blog": ["brave", "exa", "searxng", "purili"],
  repository: ["github", "brave", "exa", "searxng", "purili"],
  academic: [
    "arxiv",
    "crossref",
    "openalex",
    "brave",
    "exa",
    "searxng",
    "purili",
  ],
  discussion: ["bluesky", "hackernews", "brave", "exa", "searxng", "purili"],
  "x-discussion": ["brave", "exa", "searxng", "purili"],
};
const routingObjectives: Record<ResourceNeed, string> = {
  foundations: "Engineering foundational documentation explanation",
  documentation: "Engineering documentation implementation",
  "engineering-blog": "Engineering implementation explanation",
  repository: "Engineering implementation",
  academic: "Academic research evidence",
  discussion: "Latest public practitioner discussion",
  "x-discussion": "Latest public discussion on X",
};

/** Private session binding in the durable routing objective. It is never sent
 * as a provider query and binds approval to the reviewed exact request. */
export function routingInput(
  owner: string,
  profileVersion: number,
  request: SessionResearchRequest,
  criterion: SessionCriterion,
): RoutingPlanInput | undefined {
  const admitted = criterion.providers.filter(
    (provider) =>
      (criterion.publicQuery !== undefined &&
        routes[criterion.resourceNeed].includes(provider)) ||
      (provider === "document-http" &&
        criterion.authorizedDocuments.length > 0),
  );
  if (!admitted.length) return undefined;
  const binding = createHash("sha256")
    .update(JSON.stringify([owner, profileVersion, request, criterion.id]))
    .digest("hex");
  return {
    objective:
      routingObjectives[criterion.resourceNeed] +
      " / session-binding " +
      binding,
    publicQuery: criterion.publicQuery ?? "Authorized document acquisition",
    permittedProviders: admitted,
    maxCalls: criterion.maxCalls,
    maxMinutes: Math.max(
      1,
      Math.floor(
        request.maxMinutes /
          request.criteria.filter(
            (c) => c.publicQuery || c.authorizedDocuments.length,
          ).length,
      ),
    ),
    authorizedDocuments: criterion.authorizedDocuments,
    runLocalResearch: false,
  };
}

export function classifyResource(
  owner: string,
  document: Document,
  sourceIds: string[],
  question: string,
  focus?: SessionSearchFocus,
): SessionResource {
  const base = {
    documentId: document.id,
    documentVersion: document.version,
    title: document.content.title,
    url: document.content.canonicalUrl,
    documentType: document.content.type,
    sourceIds,
  };
  const host = new URL(document.content.canonicalUrl).hostname.toLowerCase();
  if (
    host === "x.com" ||
    host.endsWith(".x.com") ||
    host === "twitter.com" ||
    host.endsWith(".twitter.com")
  )
    return { ...base, kind: "lead", reason: "discovery-only" };
  const eligibility = classifyEvidence(document, sourceIds, true);
  if (eligibility.kind === "lead")
    return { ...base, kind: "lead", reason: eligibility.reason };

  const generic = new Set([
    "what",
    "how",
    "why",
    "when",
    "where",
    "which",
    "the",
    "this",
    "that",
    "with",
    "from",
    "into",
    "does",
    "can",
    "explain",
    "learn",
    "describe",
    "understand",
  ]);
  const queryTerms = new Set(
    question
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((s) => s.length > 2 && !generic.has(s)),
  );
  const score = (value: string) => {
    const lexical = new Set(
      value
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => queryTerms.has(t)),
    ).size;
    if (!focus) return lexical;
    const intent = phraseWeight(value, focus.intentTerms);
    if (intent === 0) return 0;
    return intent * 10 + phraseWeight(value, focus.subjectTerms) * 3 + lexical;
  };
  if (
    focus &&
    phraseWeight(
      document.content.title +
        " " +
        document.content.canonicalUrl +
        " " +
        (document.content.description ?? ""),
      [...focus.subjectTerms, ...(focus.selectedWorkloadTerms ?? [])],
    ) === 0
  )
    return { ...base, kind: "lead", reason: "no-verifiable-span" };

  const provenance = document.content.extraction;
  const description = document.content.description ?? "";
  const sourcePath = new URL(document.content.canonicalUrl).pathname;
  const codeFile =
    /\.(?:c|h|cc|cpp|cxx|hpp|rs|go|py|js|jsx|ts|tsx|java|kt|swift|rb|sh|sql|cu|cuh)$/i.test(
      sourcePath,
    );
  const pythonTutorial = /\.py$/i.test(
    new URL(document.content.canonicalUrl).pathname,
  );

  const verifiedParts = evidenceSegments(description)
    .filter(
      (part) =>
        part.text.length >= 10 &&
        !suspicious(part.text) &&
        (!/^#{1,6}\s+[^\r\n]+$/.test(part.text) ||
          (pythonTutorial && /[.!?]$/.test(part.text))),
    )
    .flatMap((part) => {
      if (!provenance) return [{ ...part, field: "description" as const }];
      const span = provenance.spans.find(
        (s) => s.start <= part.start && s.end >= part.end,
      );
      return span
        ? [
            {
              ...part,
              field: "description" as const,
              locator: {
                sourceUrl: provenance.sourceUrl,
                bodyDigest: provenance.bodyDigest,
                parser: provenance.parser,
                ordinal: span.ordinal,
                kind: span.kind,
                blockStart: span.blockStart + part.start - span.start,
                blockEnd: span.blockStart + part.end - span.start,
                ...(span.page === undefined ? {} : { page: span.page }),
              },
            },
          ]
        : [];
    });
  const matches = verifiedParts
    .filter((part) => score(part.text) > 0)
    .sort((a, b) => score(b.text) - score(a.text) || a.start - b.start);
  const cautions = verifiedParts
    .filter((p) =>
      /\b(historical|deprecated|obsolete|no longer|not current)\b/i.test(
        p.text,
      ),
    )
    .slice(0, 2);
  const selected =
    matches.length && cautions.length
      ? [
          ...new Map(
            [...matches.slice(0, 2), ...cautions].map((p) => [p.start, p]),
          ).values(),
        ]
      : matches.slice(0, 3);
  // Sentence snippets can split a timing/control-flow claim across disconnected
  // code lines. Re-expand only from the exact current authorized description,
  // within one original provenance block (never stitch text across blocks).
  function contextualize(part: (typeof verifiedParts)[number]) {
    const scope = provenance?.spans.find(
      (s) => s.start <= part.start && s.end >= part.end,
    );
    if (provenance && !scope) return part;
    const low = scope?.start ?? 0,
      high = scope?.end ?? description.length;
    const max = codeFile ? 3600 : 1200;
    let start = part.start,
      end = part.end;
    if (codeFile) {
      // Favor a complete short stored code fragment, otherwise extend by whole
      // lines on both sides within the fixed budget and original scope.
      if (high - low <= max) {
        start = low;
        end = high;
      } else {
        const prev = description.lastIndexOf("\n", start - 1);
        const next = description.indexOf("\n", end);
        start = Math.max(low, prev + 1);
        end = Math.min(high, next < 0 ? high : next + 1);
        if (end - start > max) return part;
        let extended = true;
        while (extended) {
          extended = false;
          const before = Math.max(
            low,
            description.lastIndexOf("\n", Math.max(low, start - 2)) + 1,
          );
          const afterLine = description.indexOf("\n", end);
          const after = Math.min(high, afterLine < 0 ? high : afterLine + 1);
          if (before < start && end - before <= max) {
            start = before;
            extended = true;
          }
          if (after > end && after - start <= max) {
            end = after;
            extended = true;
          }
        }
      }
    } else {
      // Ordinary prose gets its enclosing paragraph if short enough, not an
      // arbitrary text splice; acquired parser blocks remain hard boundaries.
      const prev = description.lastIndexOf("\n\n", start - 1);
      const next = description.indexOf("\n\n", end);
      const paragraphStart = Math.max(low, prev < 0 ? low : prev + 2);
      const paragraphEnd = Math.min(high, next < 0 ? high : next);
      if (paragraphEnd - paragraphStart <= max) {
        start = paragraphStart;
        end = paragraphEnd;
      }
    }
    const text = description.slice(start, end);
    if (
      text.length < 10 ||
      text.length > max ||
      suspicious(text) ||
      start > part.start ||
      end < part.end
    )
      return part;
    const locator =
      scope && provenance
        ? {
            sourceUrl: provenance.sourceUrl,
            bodyDigest: provenance.bodyDigest,
            parser: provenance.parser,
            ordinal: scope.ordinal,
            kind: scope.kind,
            blockStart: scope.blockStart + start - scope.start,
            blockEnd: scope.blockStart + end - scope.start,
            ...(scope.page === undefined ? {} : { page: scope.page }),
          }
        : undefined;
    return {
      field: "description" as const,
      start,
      end,
      text,
      ...(locator ? { locator } : {}),
    };
  }
  const passages = [
    ...new Map(
      selected.map(contextualize).map((p) => [p.start + ":" + p.end, p]),
    ).values(),
  ];
  if (!passages.length)
    return { ...base, kind: "lead", reason: "no-verifiable-span" };
  const gateway = defineSource(
    owner,
    {
      kind: "gateway",
      provider: "github",
      name: "Research Gateway / github",
      access: "private",
    },
    document.discoveredAt,
  );
  const fields = document.content.externalId?.split(":");
  const url = document.content.canonicalUrl.match(
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([a-f0-9]{40})\/(.+)$/,
  );
  const githubLocator =
    document.sourceId === gateway.id &&
    sourceIds.includes(gateway.id) &&
    fields?.[0] === "github-document-v1" &&
    url
      ? GithubDocumentLocator.safeParse({
          repository: url[1],
          commitSha: url[2],
          path: url[3],
          blobSha: fields[2],
          ...(fields[6] === "raw"
            ? {
                transport: "raw",
                sourceSha256: fields[7],
                licenseSha256: fields[8],
              }
            : {}),
          license: fields[3],
          licenseUrl: document.content.references[0],
          firstLine: Number(fields[4]),
          lastLine: Number(fields[5]),
          url:
            document.content.canonicalUrl + "#L" + fields[4] + "-L" + fields[5],
        })
      : undefined;
  return {
    ...base,
    kind: "candidate",
    contentHash: document.contentHash,
    passages,
    ...(githubLocator?.success ? { githubLocator: githubLocator.data } : {}),
  };
}
