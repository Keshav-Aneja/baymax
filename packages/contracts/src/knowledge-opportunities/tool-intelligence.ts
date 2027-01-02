import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { SearchProvider, ToolProvider } from "./research-gateway";
import { ScholarlyRequest, Doi } from "./scholarly";
import { EmergingRequest, GithubProject } from "./emerging";
import { AcquisitionInput, AcquisitionUrl } from "./acquisition";
export const ObjectiveClass = z.enum([
  "engineering",
  "academic",
  "foundational",
  "emerging",
  "verification",
  "cross-domain",
]);
export type ObjectiveClass = z.infer<typeof ObjectiveClass>;
export const ResearchDepth = z.enum(["quick", "standard", "deep"]);
export type ResearchDepth = z.infer<typeof ResearchDepth>;
export const ResearchCapability = z.enum([
  "web.search",
  "academic.search",
  "academic.citations",
  "academic.status",
  "academic.access",
  "engineering.repository",
  "engineering.documentation",
  "engineering.release",
  "social.discussion",
  "feed.discovery",
  "document.extract",
]);
export type ResearchCapability = z.infer<typeof ResearchCapability>;
export const ResearchSkill = z.enum([
  "implementation-first",
  "evidence-first",
  "foundations-first",
  "signals-to-primary",
  "verification-loop",
  "bridge-evidence-and-practice",
]);
export type ResearchSkill = z.infer<typeof ResearchSkill>;
export const CapabilityDescriptor = z
  .object({
    provider: ToolProvider,
    capabilities: ResearchCapability.array().min(1),
    enabled: z.boolean(),
    dailyLimit: z.number().int().nonnegative(),
    monthlyLimit: z.number().int().nonnegative(),
    minimumIntervalMs: z.number().int().nonnegative(),
    executionMode: z.enum(["http", "local-parser"]),
    evidence: z.enum(["discovery-only", "source-abstract", "authorized-text"]),
  })
  .strict();
export type CapabilityDescriptor = z.infer<typeof CapabilityDescriptor>;
const publicQuery = z.string().trim().min(1).max(300);
export const RoutingPlanInput = z
  .object({
    objective: z.string().trim().min(1).max(500),
    publicQuery,
    counterQuery: publicQuery.optional(),
    permittedProviders: ToolProvider.array()
      .min(1)
      .max(15)
      .refine((v) => new Set(v).size === v.length, "Duplicate provider"),
    maxCalls: z.number().int().min(1).max(12).default(5),
    maxMinutes: z.number().int().min(1).max(180).default(30),
    depth: ResearchDepth.optional(),
    doi: Doi.optional(),
    project: GithubProject.optional(),
    rssUrl: AcquisitionUrl.optional(),
    authorizedDocuments: AcquisitionInput.array().max(3).default([]),
    runLocalResearch: z.boolean().default(false),
  })
  .strict();
export type RoutingPlanInput = z.infer<typeof RoutingPlanInput>;
export const RoutedOperation = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("search"),
      provider: SearchProvider,
      query: publicQuery,
      limit: z.number().int().min(1).max(10),
    })
    .strict(),
  z
    .object({ kind: z.literal("scholarly"), request: ScholarlyRequest })
    .strict(),
  z.object({ kind: z.literal("emerging"), request: EmergingRequest }).strict(),
  z.object({ kind: z.literal("acquire"), request: AcquisitionInput }).strict(),
]);
export type RoutedOperation = z.infer<typeof RoutedOperation>;
export const ResearchBranch = z.enum([
  "foundation",
  "implementation",
  "evidence",
  "counterevidence",
  "emerging",
  "acquisition",
]);
export const RoutingStep = z
  .object({
    id: Id,
    branch: ResearchBranch,
    capability: ResearchCapability,
    provider: ToolProvider,
    operation: RoutedOperation,
    maxCalls: z.number().int().min(1).max(6),
    fallbackOf: Id.optional(),
    reason: z.string().min(1).max(240),
  })
  .strict();
export type RoutingStep = z.infer<typeof RoutingStep>;
export const RoutingPlan = z
  .object({
    id: Id,
    userId: Id,
    version: z.literal(1),
    createdAt: IsoTime,
    input: RoutingPlanInput,
    class: ObjectiveClass,
    skill: ResearchSkill,
    depth: ResearchDepth,
    steps: RoutingStep.array().max(12),
    plannedCalls: z.number().int().min(0).max(12),
    limitations: z.string().array().max(20),
  })
  .strict();
export type RoutingPlan = z.infer<typeof RoutingPlan>;
export const ExecutionApproval = z
  .object({ consent: z.literal(true), planVersion: z.literal(1) })
  .strict();
export type ExecutionApproval = z.infer<typeof ExecutionApproval>;
export const RoutingStepResult = z
  .object({
    status: z.enum([
      "succeeded",
      "partial",
      "failed",
      "deferred",
      "uncertain",
      "skipped",
    ]),
    executionIds: Id.array().max(6),
    documentIds: Id.array().max(60),
    calls: z.number().int().min(0).max(6),
    newVersions: z.number().int().min(0).max(60),
    eligibleEvidenceIds: Id.array().max(60),
    reason: z.string().max(160).optional(),
  })
  .strict();
export type RoutingStepResult = z.infer<typeof RoutingStepResult>;
export const RoutingStepState = z
  .object({
    stepId: Id,
    status: z.enum([
      "pending",
      "reserved",
      "succeeded",
      "partial",
      "failed",
      "deferred",
      "uncertain",
      "skipped",
    ]),
    reservedCalls: z.number().int().min(0).max(6),
    startedAt: IsoTime.optional(),
    finishedAt: IsoTime.optional(),
    result: RoutingStepResult.optional(),
  })
  .strict();
export type RoutingStepState = z.infer<typeof RoutingStepState>;
export const LocalResearchResult = z
  .object({
    discoveryRunId: Id,
    cycleId: Id,
    qualifiedOpportunities: z.number().int().nonnegative(),
    technicalPackages: z.number().int().nonnegative(),
    status: z.enum(["completed", "partial"]),
  })
  .strict();
export type LocalResearchResult = z.infer<typeof LocalResearchResult>;
export const RoutedRun = z
  .object({
    id: Id,
    planId: Id,
    userId: Id,
    planVersion: z.literal(1),
    status: z.enum(["pending", "running", "completed", "partial", "blocked"]),
    startedAt: IsoTime,
    updatedAt: IsoTime,
    steps: RoutingStepState.array().max(12),
    reservedCalls: z.number().int().min(0).max(12),
    actualCalls: z.number().int().min(0).max(12),
    uncertainCalls: z.number().int().min(0).max(12),
    uniqueDocumentIds: Id.array().max(120),
    eligibleEvidenceIds: Id.array().max(120),
    sufficiency: z.enum(["no-results", "metadata-only", "potential-evidence"]),
    localResearch: z
      .object({
        status: z.enum([
          "not-requested",
          "pending",
          "reserved",
          "completed",
          "partial",
          "uncertain",
          "failed",
        ]),
        startedAt: IsoTime.optional(),
        result: LocalResearchResult.optional(),
      })
      .strict(),
  })
  .strict();
export type RoutedRun = z.infer<typeof RoutedRun>;
export const RoutingTelemetry = z
  .object({
    provider: ToolProvider,
    capability: ResearchCapability,
    class: ObjectiveClass,
    attempts: z.number().int().nonnegative(),
    calls: z.number().int().nonnegative(),
    successful: z.number().int().nonnegative(),
    addedVersions: z.number().int().nonnegative(),
    eligibleEvidence: z.number().int().nonnegative(),
    uncertain: z.number().int().nonnegative(),
  })
  .strict();
export type RoutingTelemetry = z.infer<typeof RoutingTelemetry>;
