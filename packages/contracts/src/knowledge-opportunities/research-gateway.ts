import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";

export const SearchProvider = z.enum([
  "crossref",
  "arxiv",
  "brave",
  "exa",
  "searxng",
  "purili",
  "openalex",
]);
export type SearchProvider = z.infer<typeof SearchProvider>;
export const EmergingProvider = z.enum([
  "github",
  "hackernews",
  "bluesky",
  "context7",
  "rss-discovery",
]);
export type EmergingProvider = z.infer<typeof EmergingProvider>;
export const GatewaySourceProvider = z.enum([
  ...SearchProvider.options,
  ...EmergingProvider.options,
]);
export type GatewaySourceProvider = z.infer<typeof GatewaySourceProvider>;
export const ToolProvider = z.enum([
  ...GatewaySourceProvider.options,
  "opencitations",
  "unpaywall",
  "document-http",
]);
export type ToolProvider = z.infer<typeof ToolProvider>;
export const GatewaySearchInput = z
  .object({
    query: z.string().trim().min(1).max(300),
    providers: z
      .array(SearchProvider)
      .min(1)
      .max(5)
      .refine((p) => new Set(p).size === p.length, "Duplicate provider"),
    limit: z.number().int().min(1).max(10).default(10),
    consent: z.literal(true),
  })
  .strict();
export type GatewaySearchInput = z.infer<typeof GatewaySearchInput>;
export const GatewayCapability = z.object({
  provider: SearchProvider,
  capability: z.enum(["scholarly-metadata", "web-search"]),
  enabled: z.boolean(),
  dailyLimit: z.number().int().nonnegative(),
  monthlyLimit: z.number().int().nonnegative(),
  minimumIntervalMs: z.number().int().nonnegative(),
  evidence: z.enum(["discovery-only", "source-abstract"]),
});
export type GatewayCapability = z.infer<typeof GatewayCapability>;
export const ToolExecution = z.object({
  id: Id,
  userId: Id,
  provider: ToolProvider,
  status: z.enum(["reserved", "succeeded", "failed", "deferred"]),
  reason: z
    .enum([
      "disabled",
      "quota",
      "rate-limit",
      "provider-rate-limit",
      "transport",
      "invalid-data",
      "interrupted",
      "storage",
    ])
    .optional(),
  startedAt: IsoTime,
  finishedAt: IsoTime.optional(),
  reserved: z.boolean(),
  resultCount: z.number().int().nonnegative(),
  documentIds: z.array(Id).max(10),
  inserted: z.number().int().nonnegative(),
  revised: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
});
export type ToolExecution = z.infer<typeof ToolExecution>;
export const GatewaySearchResult = z.object({
  status: z.enum(["succeeded", "partial", "deferred", "failed"]),
  executions: z.array(ToolExecution).min(1).max(5),
});
export type GatewaySearchResult = z.infer<typeof GatewaySearchResult>;
