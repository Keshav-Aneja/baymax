import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { ToolExecution } from "./research-gateway";

/** Conservative canonical DOI: URLs are identity input, never fetch destinations. */
export function normalizeDoi(value: string): string | undefined {
  const clean = value
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi\s*:\s*/i, "")
    .toLowerCase();
  return clean.length <= 300 &&
    /^10\.\d{4,9}\/[a-z0-9._;():+\-/]+$/i.test(clean)
    ? clean
    : undefined;
}
export const Doi = z
  .string()
  .trim()
  .max(350)
  .transform((v, ctx) => {
    const doi = normalizeDoi(v);
    if (!doi) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Unsupported DOI identity",
      });
      return z.NEVER;
    }
    return doi;
  });
export const OpenAlexId = z
  .string()
  .trim()
  .transform((v) => v.replace(/^https:\/\/openalex\.org\//i, "").toUpperCase())
  .pipe(z.string().regex(/^W[1-9]\d{0,18}$/));
export const PaperIdentity = z
  .object({ doi: Doi.optional(), openAlexId: OpenAlexId.optional() })
  .strict()
  .refine((x) => Boolean(x.doi || x.openAlexId), "Paper identifier required");
export type PaperIdentity = z.infer<typeof PaperIdentity>;
export const ScholarlyProvider = z.enum([
  "openalex",
  "crossref",
  "opencitations",
  "unpaywall",
]);
export type ScholarlyProvider = z.infer<typeof ScholarlyProvider>;
const httpsUrl = z
  .string()
  .url()
  .max(2048)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.hash &&
        (!u.port || u.port === "443")
      );
    } catch {
      return false;
    }
  }, "Expected HTTPS link");
export const ScholarlyAuthor = z
  .object({
    name: z.string().trim().min(1).max(200),
    openAlexId: z
      .string()
      .regex(/^A[1-9]\d{0,18}$/)
      .optional(),
    orcid: z
      .string()
      .regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/)
      .optional(),
  })
  .strict();
export const PublicationWarning = z.enum([
  "retracted",
  "corrected",
  "expression-of-concern",
]);
export type PublicationWarning = z.infer<typeof PublicationWarning>;
export const ScholarlyStatus = z
  .object({
    identity: PaperIdentity,
    findings: z
      .array(
        z
          .object({
            kind: PublicationWarning,
            source: z.enum([
              "publisher",
              "retraction-watch",
              "openalex",
              "unspecified",
            ]),
            noticeDoi: Doi.optional(),
          })
          .strict(),
      )
      .max(30),
    coverage: z.literal("provider-reported-only"),
  })
  .strict();
export type ScholarlyStatus = z.infer<typeof ScholarlyStatus>;
export const PaperRecord = z
  .object({
    identity: PaperIdentity,
    title: z.string().trim().min(1).max(500),
    authors: ScholarlyAuthor.array().max(50),
    publishedYear: z.number().int().min(1400).max(2100).optional(),
    references: PaperIdentity.array().max(50),
    related: PaperIdentity.array().max(50),
    versions: z
      .array(
        z
          .object({
            relation: z.enum([
              "preprint-of",
              "has-preprint",
              "version-of",
              "has-version",
            ]),
            identity: PaperIdentity,
          })
          .strict(),
      )
      .max(30),
    warnings: ScholarlyStatus.shape.findings,
  })
  .strict();
export type PaperRecord = z.infer<typeof PaperRecord>;
export const CitationEdge = z.object({ citing: Doi, cited: Doi }).strict();
export type CitationEdge = z.infer<typeof CitationEdge>;
export const AccessLocation = z
  .object({
    url: httpsUrl,
    kind: z.enum(["landing", "pdf"]),
    license: z.string().trim().min(1).max(100).optional(),
    version: z.enum([
      "publishedVersion",
      "acceptedVersion",
      "submittedVersion",
      "unknown",
    ]),
    rights: z.literal("candidate-not-authorized-for-fetch"),
  })
  .strict();
export type AccessLocation = z.infer<typeof AccessLocation>;
export const OpenAccessRecord = z
  .object({
    identity: PaperIdentity,
    isOpen: z.boolean(),
    locations: AccessLocation.array().max(10),
  })
  .strict();
export type OpenAccessRecord = z.infer<typeof OpenAccessRecord>;
export const ScholarlyRequest = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("discover"),
      query: z.string().trim().min(1).max(300),
      limit: z.number().int().min(1).max(10).default(5),
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("resolve"),
      provider: z.enum(["openalex", "crossref"]),
      identity: PaperIdentity,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("citations"),
      doi: Doi,
      direction: z.enum(["references", "citations"]).default("references"),
      maxDepth: z.number().int().min(1).max(3).default(1),
      maxNodes: z.number().int().min(2).max(25).default(10),
      maxCalls: z.number().int().min(1).max(6).default(2),
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({ kind: z.literal("access"), doi: Doi, consent: z.literal(true) })
    .strict(),
  z
    .object({ kind: z.literal("status"), doi: Doi, consent: z.literal(true) })
    .strict(),
]);
export type ScholarlyRequest = z.infer<typeof ScholarlyRequest>;
export const ScholarlyResult = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("papers"), papers: PaperRecord.array().max(10) })
    .strict(),
  z
    .object({
      kind: z.literal("citations"),
      root: Doi,
      edges: CitationEdge.array().max(50),
    })
    .strict(),
  z.object({ kind: z.literal("access"), record: OpenAccessRecord }).strict(),
  z.object({ kind: z.literal("status"), record: ScholarlyStatus }).strict(),
]);
export type ScholarlyResult = z.infer<typeof ScholarlyResult>;
export const ScholarlyObservation = z
  .object({
    executionId: Id,
    provider: ScholarlyProvider,
    observedAt: IsoTime,
    result: ScholarlyResult,
  })
  .strict();
export type ScholarlyObservation = z.infer<typeof ScholarlyObservation>;
export const ScholarlyResponse = z
  .object({
    status: z.enum(["succeeded", "partial", "deferred", "failed"]),
    executions: ToolExecution.array().min(1).max(6),
    observations: ScholarlyObservation.array().max(6),
    discoveredNodes: Doi.array().max(25),
    edges: CitationEdge.array().max(100),
    truncated: z.boolean(),
  })
  .strict();
export type ScholarlyResponse = z.infer<typeof ScholarlyResponse>;
