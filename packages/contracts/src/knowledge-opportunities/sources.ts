import { z } from "zod";
import { ExtractedProvenance } from "./acquisition";
import { GatewaySourceProvider } from "./research-gateway";
import { Id, IsoTime } from "../user-preference-engine/identity";

export const ContentAccess = z.enum(["public", "private", "restricted"]);
export const DocumentType = z.enum([
  "social_post",
  "article",
  "newsletter",
  "research_paper",
  "documentation",
]);
const publicUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" || url.protocol === "http:") &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Expected an HTTP(S) URL without credentials");

const sourceBase = {
  name: z.string().trim().min(1).max(160),
  access: z.enum(["public", "private"]).default("private"),
};
export const SourceInput = z.discriminatedUnion("kind", [
  z
    .object({
      ...sourceBase,
      kind: z.literal("rss"),
      endpoint: publicUrl.refine(
        (value) => value.startsWith("https:"),
        "Feed retrieval requires HTTPS",
      ),
    })
    .strict(),
  z
    .object({
      ...sourceBase,
      kind: z.literal("crossref"),
      targeted: z.literal(true).optional(),
      query: z.string().trim().min(1).max(300),
    })
    .strict(),
  z
    .object({
      ...sourceBase,
      kind: z.literal("arxiv"),
      query: z.string().trim().min(1).max(300),
    })
    .strict(),
  z.object({ ...sourceBase, kind: z.literal("manual") }).strict(),
  z
    .object({
      name: sourceBase.name,
      access: z.literal("private"),
      kind: z.literal("gateway"),
      provider: GatewaySourceProvider,
    })
    .strict(),
]);
export type SourceInput = z.infer<typeof SourceInput>;
export const SourceKind = z.enum([
  "rss",
  "crossref",
  "arxiv",
  "manual",
  "gateway",
]);
export type SourceKind = z.infer<typeof SourceKind>;
export const Source = z.object({
  id: Id,
  scope: z.string().min(1),
  definition: SourceInput,
  createdAt: IsoTime,
  status: z
    .enum(["candidate", "trial", "active", "paused", "rejected"])
    .default("active"),
  lastSuccessfulSyncAt: IsoTime.optional(),
  nextSyncAt: IsoTime.optional(),
  cursor: z.string().max(4096).optional(),
  etag: z.string().max(1024).optional(),
  lastError: z.string().max(100).optional(),
});
export type Source = z.infer<typeof Source>;
export const DocumentInput = z
  .object({
    canonicalUrl: publicUrl,
    title: z.string().trim().min(1).max(500),
    description: z.string().max(8000).optional(),
    discoveryOnly: z.literal(true).optional(),
    extraction: ExtractedProvenance.optional(),
    type: DocumentType,
    externalId: z.string().max(500).optional(),
    doi: z.string().trim().min(1).max(300).optional(),
    authors: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
    publishedAt: IsoTime.optional(),
    updatedAt: IsoTime.optional(),
    access: ContentAccess.default("private"),
    references: z.array(publicUrl).max(50).default([]),
  })
  .strict();
export type DocumentInput = z.infer<typeof DocumentInput>;
export const Document = z.object({
  id: Id,
  scope: z.string().min(1),
  sourceId: Id,
  version: z.number().int().positive(),
  contentHash: z.string().length(64),
  discoveredAt: IsoTime,
  content: DocumentInput,
});
export type Document = z.infer<typeof Document>;
export const IngestionRun = z.object({
  id: Id,
  sourceId: Id,
  userId: Id,
  status: z.enum(["running", "succeeded", "failed"]),
  startedAt: IsoTime,
  finishedAt: IsoTime.optional(),
  inserted: z.number().int().nonnegative().default(0),
  revised: z.number().int().nonnegative().default(0),
  unchanged: z.number().int().nonnegative().default(0),
  error: z.string().max(100).optional(),
});
export type IngestionRun = z.infer<typeof IngestionRun>;
export const DocumentVersion = Document;
export const SourceCapabilities = z.object({
  sync: z.boolean(),
  search: z.boolean(),
  metadata: z.boolean(),
  fullText: z.boolean(),
});
export type SourceCapabilities = z.infer<typeof SourceCapabilities>;
export const ImportInput = z
  .object({ sourceId: Id, document: DocumentInput.omit({ extraction: true }) })
  .strict();
export type ImportInput = z.infer<typeof ImportInput>;
