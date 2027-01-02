import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
import { AcquisitionInput, PassageLocator } from "./acquisition";
import { RoutingPlan, RoutedRun } from "./tool-intelligence";
import { ToolProvider, ToolExecution } from "./research-gateway";
import { DocumentInput } from "./sources";

export const ResourceNeed = z.enum([
  "foundations",
  "documentation",
  "engineering-blog",
  "repository",
  "academic",
  "discussion",
  "x-discussion",
]);
export type ResourceNeed = z.infer<typeof ResourceNeed>;
const focusTerms = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .array()
  .min(1)
  .max(16)
  .refine(
    (values) =>
      new Set(values.map((v) => v.toLowerCase())).size === values.length,
    "Duplicate focus term",
  );
export const SessionSearchFocus = z
  .object({
    subjectTerms: focusTerms,
    intentTerms: focusTerms,
    preferredSourceTerms: focusTerms.optional(),
    // Owner-selected workload identifiers for private local lookup only.
    selectedWorkloadTerms: focusTerms.optional(),
    avoidLeadTerms: focusTerms.optional(),
  })
  .strict();
export type SessionSearchFocus = z.infer<typeof SessionSearchFocus>;

export const SessionCriterion = z
  .object({
    id: Id,
    question: z.string().trim().min(1).max(300),
    resourceNeed: ResourceNeed,
    searchFocus: SessionSearchFocus.optional(),
    // This is a distinct, owner-visible public phrase, not derived from the
    // private question or learner history at dispatch time.
    publicQuery: z.string().trim().min(1).max(300).optional(),
    providers: ToolProvider.array().max(15).default([]),
    maxCalls: z.number().int().min(1).max(3).default(1),
    authorizedDocuments: AcquisitionInput.array().max(2).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.providers).size !== value.providers.length)
      ctx.addIssue({ code: "custom", message: "Duplicate provider" });
    if (value.publicQuery && value.providers.length === 0)
      ctx.addIssue({ code: "custom", message: "Choose permitted providers" });
    if (
      value.resourceNeed === "x-discussion" &&
      value.publicQuery &&
      !/(?:^|\s)site:x\.com(?:\s|$)/i.test(value.publicQuery)
    )
      ctx.addIssue({
        code: "custom",
        message: "X discovery requires an explicit site:x.com public query",
      });
    if (
      value.authorizedDocuments.length &&
      !value.providers.includes("document-http")
    )
      ctx.addIssue({
        code: "custom",
        message: "Approved acquisition requires document-http",
      });
    if (
      value.authorizedDocuments.some(
        (doc, index, all) =>
          all.findIndex((other) => other.documentId === doc.documentId) !==
          index,
      )
    )
      ctx.addIssue({ code: "custom", message: "Duplicate approved document" });
  });
export type SessionCriterion = z.infer<typeof SessionCriterion>;

export const SessionResearchRequest = z
  .object({
    curriculumId: Id,
    curriculumRevision: z.number().int().positive(),
    objectiveId: Id,
    objectiveRevision: Id,
    learnerLevel: z.enum(["beginner", "intermediate", "advanced", "unknown"]),
    criteria: SessionCriterion.array().min(1).max(8),
    maxMinutes: z.number().int().min(1).max(30).default(10),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.criteria.map((c) => c.id)).size !== value.criteria.length)
      ctx.addIssue({ code: "custom", message: "Duplicate criterion" });
    const scheduled = value.criteria.filter(
      (c) => c.publicQuery || c.authorizedDocuments.length,
    );
    if (scheduled.length > value.maxMinutes)
      ctx.addIssue({
        code: "custom",
        message: "Session has fewer minutes than planned criterion routes",
      });
    if (scheduled.reduce((sum, c) => sum + c.maxCalls, 0) > 12)
      ctx.addIssue({
        code: "custom",
        message: "Session exceeds 12 external calls",
      });
  });
export type SessionResearchRequest = z.infer<typeof SessionResearchRequest>;

export const GithubDocumentLicense = z.enum([
  "Apache-2.0",
  "MIT",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
]);
export type GithubDocumentLicense = z.infer<typeof GithubDocumentLicense>;
const commitHash = z.string().regex(/^[a-f0-9]{40}$/);
const repositoryName = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/)
  .transform((v) => v.toLowerCase());
const filePath = z
  .string()
  .max(280)
  .regex(
    /^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:md|mdx|rst|txt|py)$/i,
  )
  .refine(
    (path) =>
      !/\.py$/i.test(path) ||
      /^(?:[A-Za-z0-9][A-Za-z0-9_.-]*_source|docs|tutorials)\/.+\.py$/i.test(
        path,
      ),
    "Python text must be in a documentation or tutorial source directory",
  );
export const GithubDocumentRequest = z
  .object({
    requestId: Id,
    repository: repositoryName,
    commitSha: commitHash,
    path: filePath,
    firstLine: z.number().int().min(1).max(10000),
    lastLine: z.number().int().min(1).max(10000),
    expectedBlobSha: commitHash.optional(),
    permission: z
      .object({
        basis: z.literal("owner-authorized-private-use"),
        attested: z.literal(true),
        licenseAppliesToFile: z.literal(true),
      })
      .strict(),
    consent: z.literal(true),
  })
  .strict()
  .refine(
    (v) => v.lastLine >= v.firstLine && v.lastLine - v.firstLine < 200,
    "Select at most 200 whole source lines",
  );
export type GithubDocumentRequest = z.infer<typeof GithubDocumentRequest>;
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const GithubRawDocumentRequest = GithubDocumentRequest.safeExtend({
  expectedLicense: z.enum(["Apache-2.0", "MIT", "BSD-3-Clause"]),
  expectedSha256: sha256.optional(),
});
export type GithubRawDocumentRequest = z.infer<typeof GithubRawDocumentRequest>;
export const GithubDocumentLocator = z
  .object({
    repository: repositoryName,
    commitSha: commitHash,
    path: filePath,
    blobSha: commitHash,
    transport: z.enum(["contents", "raw"]).optional(),
    sourceSha256: sha256.optional(),
    licenseSha256: sha256.optional(),
    license: GithubDocumentLicense,
    licenseUrl: z.string().url(),
    url: z.string().url(),
    firstLine: z.number().int().positive(),
    lastLine: z.number().int().positive(),
  })
  .strict();
export type GithubDocumentLocator = z.infer<typeof GithubDocumentLocator>;

export const GithubDocumentResult = z.discriminatedUnion("status", [
  z
    .object({
      status: z.enum(["imported", "unchanged"]),
      executions: ToolExecution.array().min(1).max(3),
      documentId: Id,
      documentVersion: z.number().int().positive(),
      locator: GithubDocumentLocator,
    })
    .strict(),
  z
    .object({
      status: z.enum(["failed", "deferred"]),
      executions: ToolExecution.array().min(1).max(3),
    })
    .strict(),
]);
export type GithubDocumentResult = z.infer<typeof GithubDocumentResult>;

const resourceBase = {
  documentId: Id,
  documentVersion: z.number().int().positive(),
  title: DocumentInput.shape.title,
  url: DocumentInput.shape.canonicalUrl,
  documentType: DocumentInput.shape.type,
  sourceIds: Id.array(),
  // Revalidated candidate material; it does not itself establish criterion
  // entailment, independence or reviewed readiness.
};

export const SessionResource = z.discriminatedUnion("kind", [
  z
    .object({
      ...resourceBase,
      kind: z.literal("lead"),
      reason: z.enum([
        "discovery-only",
        "no-usable-description",
        "no-provenance",
        "rights",
        "no-verifiable-span",
      ]),
    })
    .strict(),
  z
    .object({
      ...resourceBase,
      kind: z.literal("candidate"),
      contentHash: z.string().regex(/^[0-9a-f]{64}$/),
      githubLocator: GithubDocumentLocator.optional(),
      passages: z
        .object({
          text: z.string().min(10).max(3600),
          field: z.literal("description"),
          start: z.number().int().nonnegative(),
          end: z.number().int().positive(),
          locator: PassageLocator.optional(),
        })
        .strict()
        .refine(
          (p) => p.end - p.start === p.text.length,
          "Exact contiguous passage bounds required",
        )
        .array()
        .min(1)
        .max(4),
    })
    .strict(),
]);
export type SessionResource = z.infer<typeof SessionResource>;

export const CriterionResearchPacket = z
  .object({
    criterionId: Id,
    question: SessionCriterion.shape.question,
    resourceNeed: ResourceNeed,
    status: z.enum(["candidate-unverified", "missing"]),
    reason: z.enum([
      "requires-criterion-review",
      "discovery-only",
      "no-eligible-resource",
      "provider-unavailable",
      "approval-required",
      "provider-failed",
      "no-verifiable-span",
      "no-matching-lead",
    ]),
    leadAssessment: z
      .object({
        examined: z.number().int().nonnegative(),
        matched: z.number().int().nonnegative(),
        filtered: z.number().int().nonnegative(),
        subjectOnly: z.number().int().nonnegative().optional(),
        basis: z.literal("title-url-only"),
      })
      .strict()
      .optional(),
    resources: SessionResource.array().max(12),
    plan: RoutingPlan.optional(),
    run: RoutedRun.optional(),
    limitations: z.string().array().max(20),
  })
  .strict();
export type CriterionResearchPacket = z.infer<typeof CriterionResearchPacket>;

export const SessionResearchPacket = z
  .object({
    curriculumId: SessionResearchRequest.shape.curriculumId,
    curriculumRevision: SessionResearchRequest.shape.curriculumRevision,
    objectiveId: SessionResearchRequest.shape.objectiveId,
    objectiveRevision: SessionResearchRequest.shape.objectiveRevision,
    learnerLevel: SessionResearchRequest.shape.learnerLevel,
    profileVersion: z.number().int().nonnegative(),
    criteria: CriterionResearchPacket.array().max(8),
  })
  .strict();
export type SessionResearchPacket = z.infer<typeof SessionResearchPacket>;

export const SessionResearchApproval = z
  .object({
    request: SessionResearchRequest,
    profileVersion: z.number().int().nonnegative(),
    plans: z
      .object({
        criterionId: Id,
        planId: Id,
        planVersion: z.literal(1),
        consent: z.literal(true),
      })
      .strict()
      .array()
      .min(1)
      .max(8),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      new Set(value.plans.map((p) => p.criterionId)).size !==
        value.plans.length ||
      new Set(value.plans.map((p) => p.planId)).size !== value.plans.length
    )
      ctx.addIssue({ code: "custom", message: "Duplicate approval" });
  });
export type SessionResearchApproval = z.infer<typeof SessionResearchApproval>;
