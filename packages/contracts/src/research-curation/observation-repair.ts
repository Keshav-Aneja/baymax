import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";

const count = z.number().int().nonnegative();
const EvidenceState = z.enum([
  "missing",
  "supported",
  "conflicted",
  "uncertain",
]);
const version = count.positive();
const text = z.string().trim().min(1).max(500);

const Observation = z
  .object({
    actionKey: Id,
    kind: z.enum(["fixed-repair", "inspect-context", "local-query"]),
    result: z.enum([
      "no-gain",
      "poor-fit",
      "context-missing",
      "candidate-passage",
      "supported",
      "blocked",
      "failed",
    ]),
    query: text.optional(),
    recordedAt: IsoTime,
  })
  .strict();

/** Exact previously authorized anchor and bounded proposed offsets. The
 * executor still revalidates current extraction spans and rights for every
 * returned passage; the window is not an independent permission. */
const ContextCandidate = z
  .object({
    documentId: Id,
    documentVersion: version,
    passageId: Id,
    anchorStart: count,
    anchorEnd: count,
    allowedStart: count,
    allowedEnd: count,
  })
  .strict()
  .refine(
    (item) =>
      item.allowedStart <= item.anchorStart &&
      item.anchorStart < item.anchorEnd &&
      item.anchorEnd <= item.allowedEnd &&
      item.allowedEnd > item.allowedStart,
    "Invalid authorized context offsets",
  );

const Remaining = z
  .object({
    fixedRepairSteps: count,
    localReads: count,
    externalCalls: count,
    modelTokens: count,
    costMicros: count,
    deadline: IsoTime,
  })
  .strict();

export const ObservationRepairInput = z
  .object({
    ownerId: Id,
    runId: Id,
    runRevision: Id,
    objectiveRevision: Id,
    criterionId: Id,
    essential: z.boolean(),
    state: EvidenceState,
    gapKind: z.enum([
      "evidence",
      "explanation",
      "learner-prerequisite",
      "rights",
      "stale",
      "conflict",
    ]),
    // The experiment substitutes one local repair only when the authority
    // observed that ordinary repair failed and the gap recurs.
    recurringGap: z.boolean(),
    observations: Observation.array().max(40),
    contextCandidates: ContextCandidate.array().max(16),
    localQueryAlternatives: text.array().max(8),
    publicFollowupCandidate: z
      .object({ query: text, capability: Id })
      .strict()
      .optional(),
    availableCapabilities: z
      .enum(["inspect-context", "local-query", "request-approval"])
      .array()
      .max(3),
    remaining: Remaining,
    adaptationUsed: z.boolean(),
    now: IsoTime,
  })
  .strict();
export type ObservationRepairInput = z.infer<typeof ObservationRepairInput>;

const DecisionBinding = z.object({
  ownerId: Id,
  runId: Id,
  runRevision: Id,
  objectiveRevision: Id,
  criterionId: Id,
  policyVersion: Id,
  actionKey: Id,
  reason: text,
});
const LocalCost = z
  .object({
    localReads: z.literal(1),
    fixedRepairSteps: z.literal(1),
    externalCalls: z.literal(0),
    modelTokens: z.literal(0),
    costMicros: z.literal(0),
  })
  .strict();
const ContextRepair = DecisionBinding.extend({
  kind: z.literal("inspect-context"),
  target: ContextCandidate,
  reserve: LocalCost,
}).strict();
const LocalQueryRepair = DecisionBinding.extend({
  kind: z.literal("local-query"),
  query: text,
  reserve: LocalCost,
}).strict();
export const ObservationLocalRepair = z.discriminatedUnion("kind", [
  ContextRepair,
  LocalQueryRepair,
]);
export type ObservationLocalRepair = z.infer<typeof ObservationLocalRepair>;

export const ObservationRepairDecision = z.discriminatedUnion("kind", [
  ContextRepair,
  LocalQueryRepair,
  DecisionBinding.extend({
    kind: z.literal("request-approval"),
    query: text,
    capability: Id,
  }).strict(),
  DecisionBinding.extend({ kind: z.literal("stop") }).strict(),
]);
export type ObservationRepairDecision = z.infer<
  typeof ObservationRepairDecision
>;

export const ObservationRepairOutcome = z
  .object({
    actionKey: Id,
    state: EvidenceState,
    // Newly verified exact evidence refs, not just discovered candidate refs.
    verifiedEvidenceIds: Id.array().max(40),
    consumedLocalReads: z.literal(1),
    failure: z
      .enum(["failed", "stale", "rights", "deadline", "no-gain"])
      .optional(),
  })
  .strict()
  .refine(
    (result) =>
      result.state !== "supported" ||
      (!result.failure && result.verifiedEvidenceIds.length > 0),
    "Support requires verified evidence",
  );
export type ObservationRepairOutcome = z.infer<typeof ObservationRepairOutcome>;

export const ObservationRepairReceipt = z
  .object({
    decision: ObservationLocalRepair,
    outcome: ObservationRepairOutcome,
    gain: z.union([z.literal(0), z.literal(1)]),
  })
  .strict()
  .refine(
    (receipt) =>
      receipt.decision.actionKey === receipt.outcome.actionKey &&
      receipt.gain === (receipt.outcome.state === "supported" ? 1 : 0),
    "Repair receipt is not bound to its outcome",
  );
export type ObservationRepairReceipt = z.infer<typeof ObservationRepairReceipt>;

/** Read-only projection of an actually bound local criterion-repair run.
 * A preview never reserves or authorizes an action. */
export const ObservationRepairPreview = z
  .object({
    runId: Id,
    mode: z.literal("dry-run"),
    eligible: z.boolean(),
    reason: text,
    decision: ObservationLocalRepair.optional(),
  })
  .strict()
  .refine(
    (preview) => preview.eligible === (preview.decision !== undefined),
    "Eligible preview requires one exact local decision",
  );
export type ObservationRepairPreview = z.infer<typeof ObservationRepairPreview>;
