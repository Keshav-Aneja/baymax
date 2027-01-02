import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { AcquisitionUrl } from "./acquisition";
import { EmergingProvider, ToolExecution } from "./research-gateway";
const query = z.string().trim().min(1).max(300);
const limit = z.number().int().min(1).max(10).default(5);
export const GithubProject = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/)
  .refine((v) => !v.endsWith("/.") && !v.endsWith("/.."));
export const HackerNewsFeed = z.enum(["top", "new", "show"]);
export type HackerNewsFeed = z.infer<typeof HackerNewsFeed>;
export const EmergingRequest = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("github"),
      query,
      limit,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("github-project"),
      project: GithubProject,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("github-release"),
      project: GithubProject,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("bluesky"),
      query,
      limit,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("context7"),
      query,
      library: z.string().trim().min(1).max(120).optional(),
      version: z.string().trim().min(1).max(80).optional(),
      limit,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("hackernews"),
      feed: HackerNewsFeed.default("show"),
      filter: query.optional(),
      limit: z.number().int().min(1).max(5).default(3),
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal("rss"),
      url: AcquisitionUrl,
      limit,
      consent: z.literal(true),
    })
    .strict(),
]);
export type EmergingRequest = z.infer<typeof EmergingRequest>;
export const EmergingSignal = z
  .object({
    provider: EmergingProvider,
    sourceId: z.string().trim().min(1).max(300),
    title: z.string().trim().min(1).max(500),
    sourceUrl: AcquisitionUrl,
    targetUrl: AcquisitionUrl,
    projectKey: z
      .string()
      .regex(/^github:[a-z0-9_.-]+\/[a-z0-9_.-]+$/)
      .max(220)
      .optional(),
    author: z.string().trim().min(1).max(200).optional(),
    publishedAt: IsoTime.optional(),
    updatedAt: IsoTime.optional(),
    engagement: z
      .object({
        metric: z.enum(["stars", "points", "likes"]),
        count: z.number().int().nonnegative().max(1e9),
      })
      .strict()
      .optional(),
    projectVersion: z.string().trim().min(1).max(160).optional(),
    documentationVersion: z
      .object({
        requested: z.string().max(80).optional(),
        served: z.string().max(250).optional(),
        status: z.enum(["verified", "unverified", "unknown"]),
      })
      .strict()
      .optional(),
    evidence: z.literal("discovery-only"),
  })
  .strict();
export type EmergingSignal = z.infer<typeof EmergingSignal>;
export const EmergingResult = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("signals"),
      signals: EmergingSignal.array().max(10),
    })
    .strict(),
  z
    .object({
      kind: z.literal("feed-ids"),
      ids: z
        .number()
        .int()
        .positive()
        .max(Number.MAX_SAFE_INTEGER)
        .array()
        .max(5),
    })
    .strict(),
]);
export type EmergingResult = z.infer<typeof EmergingResult>;
export const EmergingObservation = z
  .object({
    executionId: Id,
    provider: EmergingProvider,
    observedAt: IsoTime,
    result: EmergingResult,
  })
  .strict();
export type EmergingObservation = z.infer<typeof EmergingObservation>;
export const EmergingCluster = z
  .object({
    key: z.string().min(1).max(2100),
    projectKey: EmergingSignal.shape.projectKey,
    resources: AcquisitionUrl.array().min(1).max(50),
    providers: EmergingProvider.array().min(1).max(5),
    authors: z.string().array().max(50),
    signalCount: z.number().int().positive(),
    firstSeenAt: IsoTime,
    lastSeenAt: IsoTime,
    newResources7d: z.number().int().nonnegative(),
    priorResources7d: z.number().int().nonnegative(),
    trend: z.enum(["emerging", "steady", "declining", "insufficient-history"]),
    evidence: z.literal("discovery-only"),
  })
  .strict();
export type EmergingCluster = z.infer<typeof EmergingCluster>;
export const EmergingResponse = z
  .object({
    status: z.enum(["succeeded", "partial", "deferred", "failed"]),
    executions: ToolExecution.array().min(1).max(6),
    observations: EmergingObservation.array().max(6),
    signals: EmergingSignal.array().max(10),
  })
  .strict();
export type EmergingResponse = z.infer<typeof EmergingResponse>;
export const EmergingOrigin = z
  .object({
    provider: EmergingProvider,
    sourceId: z.string().max(300),
    sourceUrl: AcquisitionUrl,
    projectKey: EmergingSignal.shape.projectKey,
    firstSeenAt: IsoTime,
    evidence: z.literal("discovery-only"),
  })
  .strict();
export type EmergingOrigin = z.infer<typeof EmergingOrigin>;
