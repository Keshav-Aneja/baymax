import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { ToolExecution } from "./research-gateway";
export const AcquisitionUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    try {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.hash &&
        (!u.port || u.port === "443") &&
        !Array.from(u.searchParams.keys()).some((k) =>
          /(?:token|password|key|auth|signature|credential|session)/i.test(k),
        )
      );
    } catch {
      return false;
    }
  }, "Use a public HTTPS document URL without credentials");
export const DocumentFormat = z.enum(["html", "pdf"]);
export type DocumentFormat = z.infer<typeof DocumentFormat>;
export const DocumentParser = z.enum([
  "readability",
  "pdfjs",
  "trafilatura",
  "docling",
  "grobid",
  "rendered-html",
]);
export type DocumentParser = z.infer<typeof DocumentParser>;
export const AcquisitionInput = z
  .object({
    documentId: Id,
    documentVersion: z.number().int().positive(),
    url: AcquisitionUrl,
    format: DocumentFormat,
    parser: DocumentParser.optional(),
    permission: z
      .object({
        basis: z.literal("owner-authorized-private-use"),
        attested: z.literal(true),
      })
      .strict(),
    consent: z.literal(true),
  })
  .strict();
export type AcquisitionInput = z.infer<typeof AcquisitionInput>;
export const SourceBlock = z
  .object({
    kind: z.enum([
      "paragraph",
      "heading",
      "list",
      "table",
      "figure",
      "caption",
    ]),
    text: z.string().min(1).max(12000),
    ordinal: z.number().int().nonnegative(),
    page: z.number().int().positive().max(100).optional(),
    label: z.string().max(200).optional(),
  })
  .strict();
export type SourceBlock = z.infer<typeof SourceBlock>;
export const ParsedDocument = z
  .object({
    parser: DocumentParser,
    blocks: SourceBlock.array().max(500),
    limitations: z
      .array(
        z.enum([
          "page-limit",
          "block-limit",
          "text-limit",
          "tables-unverified",
          "figures-unverified",
          "rendering-disabled",
          "alternate-unavailable",
          "ocr-unavailable",
          "offline-rendering",
        ]),
      )
      .max(10),
    truncated: z.boolean(),
  })
  .strict();
export type ParsedDocument = z.infer<typeof ParsedDocument>;
export const ExtractionQuality = z
  .object({
    score: z.number().min(0).max(1),
    textCharacters: z.number().int().nonnegative(),
    sentenceCount: z.number().int().nonnegative(),
    quarantinedBlocks: z.number().int().nonnegative(),
    retainedTextCharacters: z.number().int().min(0).max(60000),
    accessBarrier: z.boolean(),
    accepted: z.boolean(),
  })
  .strict();
export type ExtractionQuality = z.infer<typeof ExtractionQuality>;
export const ExtractionSpan = z
  .object({
    ordinal: z.number().int().nonnegative(),
    kind: SourceBlock.shape.kind,
    page: z.number().int().positive().optional(),
    label: z.string().max(200).optional(),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    blockStart: z.number().int().nonnegative(),
    blockEnd: z.number().int().positive(),
  })
  .strict()
  .refine(
    (v) => v.end > v.start && v.blockEnd - v.blockStart === v.end - v.start,
  );
export type ExtractionSpan = z.infer<typeof ExtractionSpan>;
export const ExtractedProvenance = z
  .object({
    sourceUrl: AcquisitionUrl,
    parser: DocumentParser,
    bodyDigest: z.string().regex(/^[a-f0-9]{64}$/),
    spans: ExtractionSpan.array().max(500),
  })
  .strict();
export const PassageLocator = z
  .object({
    sourceUrl: AcquisitionUrl,
    parser: DocumentParser,
    bodyDigest: z.string().regex(/^[a-f0-9]{64}$/),
    ordinal: z.number().int().nonnegative(),
    page: z.number().int().positive().optional(),
    kind: SourceBlock.shape.kind,
    blockStart: z.number().int().nonnegative(),
    blockEnd: z.number().int().positive(),
  })
  .strict();
export const ExtractionArtifact = z
  .object({
    id: Id,
    executionId: Id,
    documentId: Id,
    documentVersion: z.number().int().positive(),
    sourceDocumentVersion: z.number().int().positive(),
    sourceUrl: AcquisitionUrl,
    format: DocumentFormat,
    parser: DocumentParser,
    bodyDigest: z.string().regex(/^[a-f0-9]{64}$/),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    observedAt: IsoTime,
    permission: AcquisitionInput.shape.permission,
    quality: ExtractionQuality,
    spans: ExtractionSpan.array().max(500),
    nonEvidenceBlocks: SourceBlock.array().max(100),
    retainedBlocks: SourceBlock.array().max(500),
    limitations: ParsedDocument.shape.limitations,
    truncated: z.boolean(),
  })
  .strict();
export type ExtractionArtifact = z.infer<typeof ExtractionArtifact>;
export const AcquisitionResult = z
  .object({
    execution: ToolExecution,
    outcome: z.enum(["acquired", "unchanged", "deferred", "failed"]),
    reason: z
      .enum([
        "disabled",
        "quota",
        "rate-limit",
        "provider-rate-limit",
        "transport",
        "invalid-data",
        "extraction",
        "insufficient-text",
        "rights",
        "stale",
        "interrupted",
        "storage",
        "unsupported-format",
        "parser-unavailable",
      ])
      .optional(),
    quality: ExtractionQuality.optional(),
    artifact: ExtractionArtifact.optional(),
  })
  .strict();
export type AcquisitionResult = z.infer<typeof AcquisitionResult>;
