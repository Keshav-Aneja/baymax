import { z } from "zod";
import { Id, IsoTime } from "@baymax/contracts/user-preference-engine";
export const Provider = z.enum(["crossref", "arxiv"]);
export type Provider = z.infer<typeof Provider>;
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
const publicText = z.string().min(1).max(300);
export const Capture = z
  .object({
    fixtureId: Id,
    publicQueryId: Id,
    provider: Provider,
    syntaxVersion: z.literal("scholarly-literal-v1"),
    normalizedRequest: z
      .object({
        method: z.literal("GET"),
        endpoint: z.enum([
          "https://api.crossref.org/works",
          "https://export.arxiv.org/api/query",
        ]),
        params: z.tuple([z.string(), z.string()]).array().max(20),
      })
      .strict(),
    requestedLimit: z.number().int().min(1).max(10),
    captureAt: IsoTime,
    responseDigest: Digest,
    rightsVersion: Id,
    permittedUses: z.enum(["offline-evaluation"]).array().min(1),
    expiresAt: IsoTime.optional(),
    fixtureLocation: Id,
  })
  .strict();
export type Capture = z.infer<typeof Capture>;
export const ApprovedQuery = z.object({ id: Id, text: publicText }).strict();
export const Slot = z
  .object({
    id: Id,
    query: ApprovedQuery,
    provider: Provider,
    limit: z.number().int().min(1).max(10),
    capture: Capture,
  })
  .strict();
export type Slot = z.infer<typeof Slot>;
export const Outcome = z
  .object({
    armId: Id,
    caseId: Id,
    publicQueryId: Id,
    provider: Provider,
    executionStatus: z.enum(["succeeded", "deferred", "failed", "unknown"]),
    attemptCount: z.literal(1),
    reservedCount: z.number().int().min(0).max(1),
    returnedCount: z.number().int().nonnegative(),
    retainedCount: z.number().int().min(0).max(10),
    newVersions: z.number().int().nonnegative(),
    duplicateCount: z.number().int().nonnegative(),
    leads: z.number().int().nonnegative(),
    eligibleVersions: z.number().int().nonnegative(),
    relevantAtLevel: z.number().int().nonnegative(),
    newlySupportedCriteria: z.number().int().nonnegative(),
    newlyDeliveredEssentials: z.number().int().nonnegative(),
    elapsedMs: z.number().nonnegative(),
    blockedReason: z
      .enum([
        "disabled",
        "quota",
        "rate-limit",
        "provider-rate-limit",
        "transport",
        "invalid-data",
        "interrupted",
        "storage",
        "rights",
        "unknown",
      ])
      .optional(),
  })
  .strict();
export type Outcome = z.infer<typeof Outcome>;
export const AttemptRecord = z
  .object({
    runId: Id,
    caseId: Id,
    armId: Id,
    slotId: Id,
    publicQueryId: Id,
    provider: Provider,
    status: z.enum(["intent", "settled", "unknown"]),
    executionIds: Id.array().max(1),
    at: IsoTime,
  })
  .strict();
export type AttemptRecord = z.infer<typeof AttemptRecord>;
